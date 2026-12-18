#[path = "support/database_guard.rs"]
mod database_guard;

#[cfg(test)]
mod live_interactions {
    use axum::body::Body;
    use axum::extract::ConnectInfo;
    use axum::http::header::{AUTHORIZATION, COOKIE, IF_NONE_MATCH};
    use axum::http::{Method, Request, StatusCode};
    use chrono::Utc;
    use deadpool_redis::{Config as RedisConfig, Runtime as RedisRuntime};
    use serde_json::{json, Value};
    use sqlx::postgres::PgPoolOptions;
    use sqlx::Row;
    use std::net::SocketAddr;
    use std::sync::atomic::{AtomicU16, Ordering};
    use std::sync::Arc;
    use tower::ServiceExt;
    use uuid::Uuid;

    use auth_api::config::AppConfig;
    use auth_api::models::{EnvironmentId, UserId};
    use auth_api::repositories::redis_ephemeral::{self, VerificationCodeData};
    use auth_api::routes::build_router;
    use auth_api::services::account_security::{
        base32_decode, compute_totp_code, confirm_totp_with_config, enroll_totp_with_config,
        generate_and_store_backup_codes, get_brute_force_status,
    };
    use auth_api::services::authentication::{self, AuthContext};
    use auth_api::services::client_auth;
    use auth_api::services::identity_advanced;
    use auth_api::services::password_hasher::hash_password_async;
    use auth_api::services::sessions as session_service;
    use auth_api::services::signing_keys::{revoke_signing_key, rotate_signing_key};
    use auth_api::services::tokens::{
        invalidate_signing_key_cache, verify_legacy_es256_access_token,
    };
    use auth_api::AppState;

    static LIVE_IP_COUNTER: AtomicU16 = AtomicU16::new(10);

    fn live_redis_url() -> String {
        std::env::var("TEST_REDIS_URL")
            .unwrap_or_else(|_| "redis://:devredispassword@localhost:6379".to_string())
    }

    async fn build_live_app(redis_override: Option<String>) -> (axum::Router, AppState) {
        let db_url = std::env::var("TEST_DATABASE_URL")
            .expect("TEST_DATABASE_URL must be set for live tests");
        let db = PgPoolOptions::new()
            .max_connections(8)
            .connect(&db_url)
            .await
            .expect("connect to postgres");
        crate::database_guard::require_test_database(&db).await;

        sqlx::migrate!("./migrations")
            .run(&db)
            .await
            .expect("run migrations");

        sqlx::query("DELETE FROM signing_keys")
            .execute(&db)
            .await
            .expect("reset signing_keys for live test KEK");
        invalidate_signing_key_cache();

        let redis_url = redis_override.unwrap_or_else(live_redis_url);
        let redis = RedisConfig::from_url(&redis_url)
            .create_pool(Some(RedisRuntime::Tokio1))
            .expect("build redis pool");

        let config = Arc::new(AppConfig {
            host: "127.0.0.1".to_string(),
            port: 8080,
            database_url: db_url,
            db_max_connections: 8,
            redis_url,
            jwt_secret: "phase03_integration_test_jwt_secret_at_least_32_chars".to_string(),
            issuer_url: "https://auth.phase03.test".to_string(),
            signing_key_kek: "phase03_live_test_kek_material_at_least_32_characters_01".to_string(),
            signing_key_kek_version: "v1".to_string(),
            jwt_access_expiry_secs: 300,
            jwt_refresh_expiry_secs: 86400,
            login_max_attempts: 5,
            login_lockout_duration_secs: 900,
            verification_code_expiry_secs: 900,
            password_reset_expiry_secs: 900,
            google_client_id: Some("google-test-client-id".to_string()),
            google_client_secret: Some("google-test-client-secret".to_string()),
            google_redirect_uri: Some("http://localhost:3000/auth/google/callback".to_string()),
            github_client_id: Some("github-test-client-id".to_string()),
            github_client_secret: Some("github-test-client-secret".to_string()),
            github_redirect_uri: Some("http://localhost:3000/auth/github/callback".to_string()),
            cors_origins: vec!["http://localhost:3000".to_string()],
            cookie_secure: false,
            cookie_domain: None,
            otel_exporter_otlp_endpoint: "http://localhost:4317".to_string(),
            otel_service_name: "auth-api-test".to_string(),
            otel_service_version: "0.1.0".to_string(),
            smtp_host: None,
            smtp_port: 587,
            smtp_user: None,
            smtp_pass: None,
            smtp_from: "Auth <no-reply@example.com>".to_string(),
            smtp_from_name: "Auth".to_string(),
        });

        let state = AppState { config, db, redis };
        let router = build_router(state.clone());
        (router, state)
    }

    async fn send(app: &axum::Router, mut req: Request<Body>) -> axum::response::Response {
        let octet = (LIVE_IP_COUNTER.fetch_add(1, Ordering::Relaxed) % 240) as u8 + 10;
        req.extensions_mut()
            .insert(ConnectInfo(SocketAddr::from(([127, 0, 2, octet], 45000))));
        app.clone().oneshot(req).await.expect("send oneshot")
    }

    async fn json_body(res: axum::response::Response) -> Value {
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("read body");
        serde_json::from_slice(&bytes).expect("parse json")
    }

    async fn create_verified_legacy_user(
        state: &AppState,
        prefix: &str,
        password: &str,
    ) -> (Uuid, String) {
        let email = format!("{prefix}-{}@live.test", Uuid::new_v4().simple());
        let password_hash = hash_password_async(password.to_string())
            .await
            .expect("hash password");

        let user = sqlx::query(
            "INSERT INTO users (email, display_name, password_hash, email_verified, status) \
             VALUES ($1, $2, $3, true, 'active') RETURNING id",
        )
        .bind(&email)
        .bind("Live Tester")
        .bind(&password_hash)
        .fetch_one(&state.db)
        .await
        .expect("insert user");
        let user_id: Uuid = user.get("id");
        (user_id, email)
    }

    async fn provision_dev_env(app: &axum::Router) -> (String, String, EnvironmentId, String) {
        let dev_email = format!("dev-{}@live.test", Uuid::new_v4().simple());
        let sign_up = Request::builder()
            .method(Method::POST)
            .uri("/v1/control/auth/sign-up")
            .header("content-type", "application/json")
            .body(Body::from(
                json!({
                    "email": dev_email,
                    "password": "StrongControlPassword123!",
                    "display_name": "Live Dev",
                    "workspace_name": "Live WS"
                })
                .to_string(),
            ))
            .unwrap();
        let res = send(app, sign_up).await;
        assert_eq!(res.status(), StatusCode::CREATED);

        let mut dev_cookie = String::new();
        let mut csrf = String::new();
        for raw in res
            .headers()
            .get_all("set-cookie")
            .iter()
            .filter_map(|v| v.to_str().ok())
        {
            if let Some(first) = raw.split(';').next().map(str::trim) {
                if first.starts_with("dev_session_token=") {
                    dev_cookie = first.to_string();
                } else if let Some(val) = first.strip_prefix("csrf_token=") {
                    csrf = val.to_string();
                }
            }
        }
        let cookie_header = format!("{dev_cookie}; csrf_token={csrf}");

        let ws_res = send(
            app,
            Request::builder()
                .method(Method::GET)
                .uri("/v1/control/workspaces")
                .header(COOKIE, &cookie_header)
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(ws_res.status(), StatusCode::OK);
        let ws_list = json_body(ws_res).await;
        let ws_id = ws_list[0]["id"].as_str().unwrap().to_string();

        let app_res = send(
            app,
            Request::builder()
                .method(Method::POST)
                .uri("/v1/control/applications")
                .header(COOKIE, &cookie_header)
                .header("x-csrf-token", &csrf)
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "workspace_id": ws_id,
                        "name": "Live App",
                        "slug": format!("live-app-{}", &Uuid::new_v4().simple().to_string()[..8])
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(app_res.status(), StatusCode::CREATED);
        let app_body = json_body(app_res).await;
        let env_id: EnvironmentId = app_body["environments"]
            .as_array()
            .unwrap()
            .iter()
            .find(|e| e["kind"] == "development")
            .unwrap()["id"]
            .as_str()
            .unwrap()
            .parse()
            .unwrap();
        let pk = app_body["development_publishable_key"]
            .as_str()
            .unwrap()
            .to_string();
        (cookie_header, csrf, env_id, pk)
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_health_and_readiness_endpoints_succeed() {
        let (app, _) = build_live_app(None).await;
        for path in ["/health", "/ready"] {
            let res = send(
                &app,
                Request::builder().uri(path).body(Body::empty()).unwrap(),
            )
            .await;
            assert_eq!(res.status(), StatusCode::OK);
        }
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL and TEST_REDIS_URL"]
    async fn readiness_rejects_mismatched_kek_without_replacing_the_key() {
        use auth_api::services::signing_keys::ensure_active_signing_key;

        let (app, mut state) = build_live_app(None).await;
        let original = ensure_active_signing_key(&state.db, &state.config)
            .await
            .unwrap();
        Arc::make_mut(&mut state.config).signing_key_kek = Uuid::new_v4().to_string();
        let mismatched = build_router(state.clone());
        let request = || {
            Request::builder()
                .uri("/ready")
                .body(Body::empty())
                .unwrap()
        };
        let response = send(&mismatched, request()).await;
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(json_body(response).await["checks"]["signing_key"], "error");
        let after = ensure_active_signing_key(&state.db, &state.config)
            .await
            .unwrap();
        assert_eq!(after.id, original.id);
        assert_eq!(after.private_key_encrypted, original.private_key_encrypted);
        assert_eq!(send(&app, request()).await.status(), StatusCode::OK);
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_jwks_etag_and_openid_discovery() {
        let (app, _) = build_live_app(None).await;
        let jwks = send(
            &app,
            Request::builder()
                .uri("/.well-known/jwks.json")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(jwks.status(), StatusCode::OK);
        let etag = jwks
            .headers()
            .get("etag")
            .unwrap()
            .to_str()
            .unwrap()
            .to_string();

        let not_modified = send(
            &app,
            Request::builder()
                .uri("/.well-known/jwks.json")
                .header(IF_NONE_MATCH, etag)
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(not_modified.status(), StatusCode::NOT_MODIFIED);

        let oidc = send(
            &app,
            Request::builder()
                .uri("/.well-known/openid-configuration")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(oidc.status(), StatusCode::OK);
        let doc = json_body(oidc).await;
        assert_eq!(doc["issuer"], "https://auth.phase03.test");
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_duplicate_registration_is_non_enumerating() {
        let (app, state) = build_live_app(None).await;
        let (_, existing_email) =
            create_verified_legacy_user(&state, "dup-reg", "StrongPass123!").await;

        let res = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/register")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": existing_email,
                        "password": "AnotherPassword123!",
                        "display_name": "Probe"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(res.status(), StatusCode::OK);
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_totp_enrollment_encrypts_secret_at_rest_and_enforces_login_mfa() {
        let (app, state) = build_live_app(None).await;
        let (user_id, email) =
            create_verified_legacy_user(&state, "mfa", "StrongMfaPass123!").await;

        let enrolled = enroll_totp_with_config(&state.db, &state.config, user_id, &email)
            .await
            .expect("enroll totp");
        let stored_row =
            sqlx::query("SELECT secret_base32 FROM user_totp_credentials WHERE user_id = $1")
                .bind(user_id)
                .fetch_one(&state.db)
                .await
                .expect("fetch totp row");
        let stored_val: String = stored_row.get("secret_base32");
        assert!(stored_val.starts_with("enc:v1:"));
        assert!(!stored_val.contains(&enrolled.secret));

        let bytes = base32_decode(&enrolled.secret).unwrap();
        let code = compute_totp_code(&bytes, Utc::now().timestamp() as u64);
        assert!(
            confirm_totp_with_config(&state.db, &state.config, user_id, &code)
                .await
                .unwrap()
        );

        let no_mfa_res = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "StrongMfaPass123!"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(no_mfa_res.status(), StatusCode::UNAUTHORIZED);
        let no_mfa_json = json_body(no_mfa_res).await;
        assert_eq!(no_mfa_json["error"]["code"], "SECOND_FACTOR_REQUIRED");

        let bad_mfa_res = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "StrongMfaPass123!",
                        "second_factor_code": "000000"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(bad_mfa_res.status(), StatusCode::UNAUTHORIZED);
        let bad_mfa_json = json_body(bad_mfa_res).await;
        assert_eq!(bad_mfa_json["error"]["code"], "INVALID_SECOND_FACTOR");

        let valid_code = compute_totp_code(&bytes, Utc::now().timestamp() as u64);
        let ok_res = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "StrongMfaPass123!",
                        "second_factor_code": valid_code
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(ok_res.status(), StatusCode::OK);
        let ok_json = json_body(ok_res).await;
        let at = ok_json["tokens"]["access_token"].as_str().unwrap();
        let claims = verify_legacy_es256_access_token(&state.db, at)
            .await
            .unwrap();
        assert!(claims.sid.is_some());
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_backup_code_unlocks_mfa_login_once_then_rejects_replay() {
        let (app, state) = build_live_app(None).await;
        let (user_id, email) =
            create_verified_legacy_user(&state, "backup", "BackupPass123!").await;
        let enrolled = enroll_totp_with_config(&state.db, &state.config, user_id, &email)
            .await
            .unwrap();
        let bytes = base32_decode(&enrolled.secret).unwrap();
        let code = compute_totp_code(&bytes, Utc::now().timestamp() as u64);
        assert!(
            confirm_totp_with_config(&state.db, &state.config, user_id, &code)
                .await
                .unwrap()
        );

        let backup = generate_and_store_backup_codes(&state.db, user_id)
            .await
            .unwrap();
        let first_code = backup.codes[0].clone();

        let first_login = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "BackupPass123!",
                        "second_factor_code": first_code
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(first_login.status(), StatusCode::OK);

        let replay = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "BackupPass123!",
                        "second_factor_code": backup.codes[0]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(replay.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(
            json_body(replay).await["error"]["code"],
            "INVALID_SECOND_FACTOR"
        );
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_sessions_mark_current_and_revoke_others_preserves_caller() {
        let (app, state) = build_live_app(None).await;
        let (_, email) = create_verified_legacy_user(&state, "sess", "SessionPass123!").await;

        let login_one = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"email": email, "password": "SessionPass123!"}).to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(login_one.status(), StatusCode::OK);
        let login_one_json = json_body(login_one).await;
        let tok1 = login_one_json["tokens"]["access_token"]
            .as_str()
            .unwrap()
            .to_string();
        let rt1 = login_one_json["tokens"]["refresh_token"]
            .as_str()
            .unwrap()
            .to_string();

        let login_two = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/login")
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"email": email, "password": "SessionPass123!"}).to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(login_two.status(), StatusCode::OK);
        let tok2 = json_body(login_two).await["tokens"]["access_token"]
            .as_str()
            .unwrap()
            .to_string();

        let list_before = send(
            &app,
            Request::builder()
                .method(Method::GET)
                .uri("/sessions")
                .header(AUTHORIZATION, format!("Bearer {tok2}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(list_before.status(), StatusCode::OK);
        let sessions_before = json_body(list_before).await;
        let arr = sessions_before.as_array().unwrap();
        assert_eq!(arr.len(), 2);
        assert_eq!(arr.iter().filter(|s| s["is_current"] == true).count(), 1);

        let step_up = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/users/security/step-up")
                .header(AUTHORIZATION, format!("Bearer {tok2}"))
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"password": "SessionPass123!"}).to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(step_up.status(), StatusCode::OK);
        let step_up_token = json_body(step_up).await["step_up_token"]
            .as_str()
            .unwrap()
            .to_string();

        let revoke = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/users/security/sessions/revoke-others")
                .header(AUTHORIZATION, format!("Bearer {tok2}"))
                .header("x-step-up-token", step_up_token)
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(revoke.status(), StatusCode::NO_CONTENT);

        let list_after = send(
            &app,
            Request::builder()
                .method(Method::GET)
                .uri("/sessions")
                .header(AUTHORIZATION, format!("Bearer {tok2}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(list_after.status(), StatusCode::OK);
        let sessions_after = json_body(list_after).await;
        let remaining = sessions_after.as_array().unwrap();
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0]["is_current"], true);

        let revoked_refresh = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/auth/refresh")
                .header("content-type", "application/json")
                .body(Body::from(json!({"refresh_token": rt1}).to_string()))
                .unwrap(),
        )
        .await;
        assert_eq!(revoked_refresh.status(), StatusCode::UNAUTHORIZED);
        let _ = tok1;
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_account_security_requires_authentication() {
        let (app, _) = build_live_app(None).await;
        let res = send(
            &app,
            Request::builder()
                .uri("/users/security/summary")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_secondary_email_duplicate_maps_to_validation_422() {
        let (app, state) = build_live_app(None).await;
        let (_, _, env_id, _) = provision_dev_env(&app).await;
        let (user1, email1) =
            create_verified_legacy_user(&state, "sec1", "SecondaryPass123!").await;
        let (user2, _) = create_verified_legacy_user(&state, "sec2", "SecondaryPass123!").await;

        let shared_alias = format!("alias-{}@live.test", Uuid::new_v4().simple());
        let (_, otp1) = identity_advanced::add_user_email(
            &state.db,
            &state.redis,
            UserId::from(user1),
            &shared_alias,
        )
        .await
        .unwrap();
        identity_advanced::verify_user_email(
            &state.db,
            &state.redis,
            env_id,
            UserId::from(user1),
            &shared_alias,
            &otp1,
        )
        .await
        .expect("first verify succeeds");

        let (_, otp2) = identity_advanced::add_user_email(
            &state.db,
            &state.redis,
            UserId::from(user2),
            &shared_alias,
        )
        .await
        .unwrap();
        let err = identity_advanced::verify_user_email(
            &state.db,
            &state.redis,
            env_id,
            UserId::from(user2),
            &shared_alias,
            &otp2,
        )
        .await
        .unwrap_err();
        let (status, env) = err.to_envelope(None);
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(env.error.code, "VALIDATION_ERROR");
        assert!(!email1.is_empty());
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_atomic_redis_verification_code_allows_single_consumer() {
        let (_, state) = build_live_app(None).await;
        let uid = Uuid::new_v4();
        let code = format!("vcode-{}", Uuid::new_v4().simple());
        let payload = VerificationCodeData {
            user_id: uid,
            email: "verify-atomic@live.test".to_string(),
        };
        redis_ephemeral::store_verification_code(&state.redis, &code, &payload, 120)
            .await
            .expect("store code");
        let first = redis_ephemeral::consume_verification_code(&state.redis, &code)
            .await
            .expect("consume first");
        let second = redis_ephemeral::consume_verification_code(&state.redis, &code)
            .await
            .expect("consume second");
        assert_eq!(first, Some(payload));
        assert!(second.is_none());
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_atomic_redis_password_reset_token_allows_single_consumer() {
        let (_, state) = build_live_app(None).await;
        let token_hash = format!("hash_{}", Uuid::new_v4().simple());
        let uid = Uuid::new_v4();
        redis_ephemeral::store_password_reset_token(&state.redis, &token_hash, uid, 120)
            .await
            .expect("store reset hash");
        let first = redis_ephemeral::consume_password_reset_token(&state.redis, &token_hash)
            .await
            .expect("consume first");
        let second = redis_ephemeral::consume_password_reset_token(&state.redis, &token_hash)
            .await
            .expect("consume second");
        assert_eq!(first, Some(uid));
        assert!(second.is_none());
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_client_sign_in_enforces_user_totp_and_env_require_mfa() {
        let (app, state) = build_live_app(None).await;
        let (dev_cookie, csrf, env_id, pk) = provision_dev_env(&app).await;
        let email = format!("tenant-mfa-{}@live.test", Uuid::new_v4().simple());

        let (_, otp) = client_auth::initiate_sign_up(
            &state.db,
            &state.config,
            env_id,
            &email,
            "TenantSecret123!",
            "Tenant User",
        )
        .await
        .expect("init sign up");

        let verify = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/v1/client/auth/sign-up/verify")
                .header("x-publishable-key", &pk)
                .header("content-type", "application/json")
                .body(Body::from(json!({"email": email, "code": otp}).to_string()))
                .unwrap(),
        )
        .await;
        assert_eq!(verify.status(), StatusCode::CREATED);
        let verify_json = json_body(verify).await;
        let user_id: Uuid = verify_json["user"]["sub"]
            .as_str()
            .unwrap()
            .parse()
            .unwrap();

        sqlx::query("UPDATE application_environments SET require_mfa = true WHERE id = $1")
            .bind(env_id)
            .execute(&state.db)
            .await
            .unwrap();

        let blocked_without_enrollment = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/v1/client/auth/sign-in")
                .header("x-publishable-key", &pk)
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"email": email, "password": "TenantSecret123!"}).to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(blocked_without_enrollment.status(), StatusCode::FORBIDDEN);

        let enrolled = enroll_totp_with_config(&state.db, &state.config, user_id, &email)
            .await
            .unwrap();
        let bytes = base32_decode(&enrolled.secret).unwrap();
        let code = compute_totp_code(&bytes, Utc::now().timestamp() as u64);
        assert!(
            confirm_totp_with_config(&state.db, &state.config, user_id, &code)
                .await
                .unwrap()
        );

        let missing_code = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/v1/client/auth/sign-in")
                .header("x-publishable-key", &pk)
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({"email": email, "password": "TenantSecret123!"}).to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(missing_code.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(
            json_body(missing_code).await["error"]["code"],
            "SECOND_FACTOR_REQUIRED"
        );

        let valid_code = compute_totp_code(&bytes, Utc::now().timestamp() as u64);
        let mfa_ok = send(
            &app,
            Request::builder()
                .method(Method::POST)
                .uri("/v1/client/auth/sign-in")
                .header("x-publishable-key", &pk)
                .header("content-type", "application/json")
                .body(Body::from(
                    json!({
                        "email": email,
                        "password": "TenantSecret123!",
                        "second_factor_code": valid_code
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await;
        assert_eq!(mfa_ok.status(), StatusCode::OK);
        assert!(!dev_cookie.is_empty());
        assert!(!csrf.is_empty());
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_signing_key_rotation_and_revocation_invalidate_cache() {
        let (_, state) = build_live_app(None).await;
        let (user_id, email) =
            create_verified_legacy_user(&state, "keyrot", "RotatePass123!").await;
        let rt_seed = format!("rt_keyrot_{}", Uuid::new_v4().simple());
        let sess = session_service::create_session(
            &state.db,
            &state.redis,
            user_id,
            &rt_seed,
            std::time::Duration::from_secs(86400),
            None,
            None,
            None,
        )
        .await
        .unwrap();

        let (_, pair1) = authentication::login(
            AuthContext {
                config: &state.config,
                db: &state.db,
                redis: &state.redis,
            },
            email,
            "RotatePass123!".to_string(),
            None,
            None,
        )
        .await
        .unwrap();
        let header1 = jsonwebtoken::decode_header(&pair1.access_token).unwrap();
        let old_kid = header1.kid.unwrap();

        assert!(
            verify_legacy_es256_access_token(&state.db, &pair1.access_token)
                .await
                .is_ok()
        );

        let rotated = rotate_signing_key(&state.db, &state.config)
            .await
            .expect("rotate key");
        assert_ne!(rotated.kid, old_kid);
        assert!(
            verify_legacy_es256_access_token(&state.db, &pair1.access_token)
                .await
                .is_ok()
        );

        revoke_signing_key(&state.db, &old_kid)
            .await
            .expect("revoke old key");
        assert!(
            verify_legacy_es256_access_token(&state.db, &pair1.access_token)
                .await
                .is_err()
        );
        let _ = sess;
    }

    #[tokio::test]
    #[ignore = "requires TEST_DATABASE_URL"]
    async fn live_redis_outage_degrades_session_and_brute_force_gracefully() {
        let (app, state) = build_live_app(Some("redis://127.0.0.1:6399".to_string())).await;
        let (user_id, email) =
            create_verified_legacy_user(&state, "outage", "OutagePass123!").await;

        let rt_seed = format!("rt_outage_{}", Uuid::new_v4().simple());
        let created = session_service::create_session(
            &state.db,
            &state.redis,
            user_id,
            &rt_seed,
            std::time::Duration::from_secs(3600),
            Some("TestUA".to_string()),
            Some("127.0.0.1".to_string()),
            None,
        )
        .await
        .expect("session creation succeeds even when redis is down");
        assert_eq!(created.user_id, user_id);

        let bf = get_brute_force_status(&state.db, &state.redis, &email)
            .await
            .expect("brute force status degrades without 500");
        assert!(bf.protected);
        assert!(!bf.is_locked);

        let health = send(
            &app,
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
        assert_eq!(health.status(), StatusCode::OK);
    }
}
