use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{header, HeaderMap, HeaderValue, Method, Request, StatusCode};
use axum::middleware;
use axum::routing::{delete, get, patch, post, put};
use axum::{Extension, Router};
use axum_extra::extract::cookie::CookieJar;
use chrono::{Duration, Utc};
use deadpool_redis::{Config as RedisConfig, Pool as RedisPool, Runtime as RedisRuntime};
use ipnet::IpNet;
use sqlx::postgres::PgPoolOptions;
use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use tower::ServiceExt;

use auth_api::config::AppConfig;
use auth_api::middleware::csrf::{csrf_protection_middleware, generate_csrf_token};
use auth_api::middleware::rate_limit::{
    api_rate_limit_layer, auth_rate_limit_layer, extract_request_ip, parse_trusted_proxy_ranges,
    resolve_client_ip, sensitive_rate_limit_layer, ResolvedClientIp,
};
use auth_api::middleware::security_headers::security_headers_middleware;
use auth_api::models::EnvironmentKind;
use auth_api::services::account_security::{
    analyze_ip_reputation, base32_decode, base32_encode, build_totp_uri,
    compute_device_fingerprint, compute_totp_code, detect_impossible_travel, generate_backup_codes,
    generate_totp_secret, hash_backup_code, haversine_distance_km, parse_device_details,
    verify_totp_code,
};
use auth_api::services::cookies::{
    attach_auth_cookies, build_csrf_cookie, build_refresh_cookie, build_session_cookie,
    clear_auth_cookies,
};
use auth_api::services::domains::{
    generate_dns_verification_token, validate_domain_name, validate_origin, validate_redirect_uri,
    validate_slug,
};
use auth_api::AppState;

fn test_config(secure: bool, domain: Option<&str>) -> AppConfig {
    AppConfig {
        host: "127.0.0.1".to_string(),
        port: 8080,
        database_url: "postgres://localhost/test".to_string(),
        db_max_connections: 2,
        redis_url: "redis://127.0.0.1:6399".to_string(),
        jwt_secret: "test_secret_at_least_32_characters_long".to_string(),
        issuer_url: "https://auth.example.com".to_string(),
        signing_key_kek: "kek_test_at_least_32_characters_long_now".to_string(),
        signing_key_kek_version: "v1".to_string(),
        jwt_access_expiry_secs: 900,
        jwt_refresh_expiry_secs: 86400,
        login_max_attempts: 5,
        login_lockout_duration_secs: 900,
        verification_code_expiry_secs: 600,
        password_reset_expiry_secs: 600,
        google_client_id: None,
        google_client_secret: None,
        google_redirect_uri: None,
        github_client_id: None,
        github_client_secret: None,
        github_redirect_uri: None,
        cors_origins: vec!["https://app.example.com".to_string()],
        cookie_secure: secure,
        cookie_domain: domain.map(str::to_string),
        otel_exporter_otlp_endpoint: "http://localhost:4317".to_string(),
        otel_service_name: "auth-api-test".to_string(),
        otel_service_version: "0.1.0".to_string(),
        smtp_host: None,
        smtp_port: 587,
        smtp_user: None,
        smtp_pass: None,
        smtp_from: "Auth <no-reply@example.com>".to_string(),
        smtp_from_name: "Auth".to_string(),
    }
}

fn dead_redis_app_state() -> AppState {
    let redis: RedisPool = RedisConfig::from_url("redis://127.0.0.1:6399")
        .create_pool(Some(RedisRuntime::Tokio1))
        .expect("pool builder succeeds lazily");
    let db = PgPoolOptions::new()
        .connect_lazy("postgres://postgres:postgres@127.0.0.1:5432/postgres")
        .expect("lazy db pool builds without I/O");
    AppState {
        config: Arc::new(test_config(false, None)),
        db,
        redis,
    }
}

#[test]
fn test_parse_trusted_proxy_ranges_valid_ipv4_and_ipv6_cidrs() {
    let ranges = parse_trusted_proxy_ranges("10.0.0.0/8, 192.168.1.5/32, ::1/128").unwrap();
    assert_eq!(ranges.len(), 3);
    assert_eq!(ranges[0], "10.0.0.0/8".parse::<IpNet>().unwrap());
    assert_eq!(ranges[2], "::1/128".parse::<IpNet>().unwrap());
}

#[test]
fn test_parse_trusted_proxy_ranges_rejects_invalid_cidr() {
    assert!(parse_trusted_proxy_ranges("not-an-ip").is_err());
    assert!(parse_trusted_proxy_ranges("192.168.1.5").is_err());
    assert!(parse_trusted_proxy_ranges("10.0.0.0/8, bad").is_err());
}

#[test]
fn test_parse_trusted_proxy_ranges_empty_and_whitespace() {
    assert!(parse_trusted_proxy_ranges("").unwrap().is_empty());
    assert!(parse_trusted_proxy_ranges("   ,  ").unwrap().is_empty());
}

#[test]
fn test_resolve_client_ip_untrusted_peer_ignores_xff() {
    let peer: IpAddr = "203.0.113.5".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("x-forwarded-for", HeaderValue::from_static("1.2.3.4"));
    assert_eq!(resolve_client_ip(&headers, peer, &trusted).unwrap(), peer);
}

#[test]
fn test_resolve_client_ip_trusted_proxy_walks_right_to_left() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8, 172.16.0.0/12").unwrap();
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_static("9.9.9.9, 198.51.100.77, 172.16.10.2"),
    );
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap(),
        "198.51.100.77".parse::<IpAddr>().unwrap()
    );
}

#[test]
fn test_resolve_client_ip_all_hops_trusted_falls_back_to_leftmost() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_static("10.0.0.5, 10.0.0.6"),
    );
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap(),
        "10.0.0.5".parse::<IpAddr>().unwrap()
    );
}

#[test]
fn test_resolve_client_ip_rejects_malformed_xff_on_trusted_peer() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("x-forwarded-for", HeaderValue::from_static("garbage-hop"));
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap_err(),
        StatusCode::BAD_REQUEST
    );
}

#[test]
fn test_resolve_client_ip_rejects_excessive_xff_hops() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let many_hops = vec!["10.0.0.2"; 33].join(", ");
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_str(&many_hops).unwrap(),
    );
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap_err(),
        StatusCode::BAD_REQUEST
    );
}

#[test]
fn test_resolve_client_ip_ipv6_trusted_proxy_and_v4mapped_canonicalization() {
    let peer: IpAddr = "fd00::1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("fd00::/8").unwrap();
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_static("::ffff:198.51.100.77"),
    );
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap(),
        "198.51.100.77".parse::<IpAddr>().unwrap()
    );
}

#[test]
fn test_extract_request_ip_prefers_resolved_extension_over_headers() {
    let mut headers = HeaderMap::new();
    headers.insert("x-forwarded-for", HeaderValue::from_static("8.8.8.8"));
    let ext = Some(ResolvedClientIp("198.51.100.88".parse().unwrap()));
    assert_eq!(
        extract_request_ip(&headers, ext),
        Some("198.51.100.88".to_string())
    );
}

#[test]
fn test_extract_request_ip_without_trusted_proxy_env_ignores_spoofed_xff() {
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_static("198.51.100.1, 10.0.0.2"),
    );
    assert_eq!(extract_request_ip(&headers, None), None);
}

#[tokio::test]
async fn test_rate_limiter_fallback_allows_requests_without_connect_info_or_redis() {
    let state = dead_redis_app_state();
    let app = Router::new()
        .route("/probe", get(|| async { StatusCode::OK }))
        .layer(api_rate_limit_layer())
        .layer(Extension(state));

    let res = app
        .oneshot(
            Request::builder()
                .uri("/probe")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_rate_limiter_sensitive_layer_enforces_burst_and_retry_after_on_fallback() {
    let state = dead_redis_app_state();
    let app = Router::new()
        .route("/login", post(|| async { StatusCode::OK }))
        .layer(sensitive_rate_limit_layer())
        .layer(Extension(state));

    let ip = SocketAddr::from(([198, 51, 100, 99], 54321));
    let mut saw_429 = false;
    for _ in 0..8 {
        let mut req = Request::builder()
            .method(Method::POST)
            .uri("/login")
            .body(Body::empty())
            .unwrap();
        req.extensions_mut().insert(ConnectInfo(ip));
        let res = app.clone().oneshot(req).await.unwrap();
        if res.status() == StatusCode::TOO_MANY_REQUESTS {
            assert!(res.headers().contains_key("retry-after"));
            saw_429 = true;
            break;
        }
        assert_eq!(res.status(), StatusCode::OK);
    }
    assert!(saw_429);
}

#[tokio::test]
async fn test_rate_limiter_isolates_distinct_client_ips() {
    let state = dead_redis_app_state();
    let app = Router::new()
        .route("/sensitive", post(|| async { StatusCode::OK }))
        .layer(auth_rate_limit_layer())
        .layer(Extension(state));

    let ip_a = SocketAddr::from(([198, 51, 100, 10], 1111));
    let ip_b = SocketAddr::from(([198, 51, 100, 11], 2222));

    for _ in 0..6 {
        let mut req = Request::builder()
            .method(Method::POST)
            .uri("/sensitive")
            .body(Body::empty())
            .unwrap();
        req.extensions_mut().insert(ConnectInfo(ip_a));
        let _ = app.clone().oneshot(req).await.unwrap();
    }

    let mut req_b = Request::builder()
        .method(Method::POST)
        .uri("/sensitive")
        .body(Body::empty())
        .unwrap();
    req_b.extensions_mut().insert(ConnectInfo(ip_b));
    let res_b = app.oneshot(req_b).await.unwrap();
    assert_eq!(res_b.status(), StatusCode::OK);
}

fn build_csrf_test_app() -> Router {
    Router::new()
        .route("/users/me", get(|| async { StatusCode::OK }))
        .route("/users/me", patch(|| async { StatusCode::OK }))
        .route("/users/me", put(|| async { StatusCode::OK }))
        .route("/users/me", delete(|| async { StatusCode::OK }))
        .route("/users/me/action", post(|| async { StatusCode::OK }))
        .route("/auth/login", post(|| async { StatusCode::OK }))
        .route("/auth/register", post(|| async { StatusCode::OK }))
        .route("/auth/refresh", post(|| async { StatusCode::OK }))
        .route("/v1/client/auth/sign-in", post(|| async { StatusCode::OK }))
        .route("/v1/backend/users", post(|| async { StatusCode::OK }))
        .route("/oauth2/token", post(|| async { StatusCode::OK }))
        .layer(middleware::from_fn(csrf_protection_middleware))
}

#[tokio::test]
async fn test_csrf_allows_safe_get_without_tokens() {
    let app = build_csrf_test_app();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/users/me")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_csrf_rejects_post_with_cookie_and_no_csrf_header() {
    let app = build_csrf_test_app();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/users/me/action")
                .header(header::COOKIE, "session_token=abc; csrf_token=tok123")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn test_csrf_rejects_patch_put_delete_on_mismatch() {
    let app = build_csrf_test_app();
    for method in [Method::PATCH, Method::PUT, Method::DELETE] {
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(method)
                    .uri("/users/me")
                    .header(header::COOKIE, "session_token=abc; csrf_token=right")
                    .header("x-csrf-token", "wrong")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::FORBIDDEN);
    }
}

#[tokio::test]
async fn test_csrf_allows_matching_cookie_and_header() {
    let token = generate_csrf_token();
    let app = build_csrf_test_app();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/users/me/action")
                .header(
                    header::COOKIE,
                    format!("session_token=abc; csrf_token={token}"),
                )
                .header("x-csrf-token", token)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_csrf_bypasses_pure_bearer_without_session_cookie() {
    let app = build_csrf_test_app();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/users/me")
                .header(header::AUTHORIZATION, "Bearer jwt-token")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
}

#[tokio::test]
async fn test_csrf_still_enforced_when_both_bearer_and_session_cookie_present() {
    let app = build_csrf_test_app();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/users/me")
                .header(header::AUTHORIZATION, "Bearer jwt-token")
                .header(header::COOKIE, "session_token=abc; csrf_token=tok1")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FORBIDDEN);
}

macro_rules! csrf_public_route_test {
    ($name:ident, $uri:expr) => {
        #[tokio::test]
        async fn $name() {
            let app = build_csrf_test_app();
            let res = app
                .oneshot(
                    Request::builder()
                        .method(Method::POST)
                        .uri($uri)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK);
        }
    };
}

csrf_public_route_test!(test_csrf_exempt_auth_login, "/auth/login");
csrf_public_route_test!(test_csrf_exempt_auth_register, "/auth/register");
csrf_public_route_test!(test_csrf_exempt_auth_refresh, "/auth/refresh");
csrf_public_route_test!(test_csrf_exempt_client_sign_in, "/v1/client/auth/sign-in");
csrf_public_route_test!(test_csrf_exempt_backend_users, "/v1/backend/users");
csrf_public_route_test!(test_csrf_exempt_oauth2_token, "/oauth2/token");

#[tokio::test]
async fn test_security_headers_middleware_sets_hardened_headers_and_strips_server() {
    let app = Router::new()
        .route(
            "/ok",
            get(|| async {
                let mut res = axum::response::Response::new(Body::empty());
                res.headers_mut()
                    .insert("server", HeaderValue::from_static("SecretServer/1.0"));
                res
            }),
        )
        .layer(middleware::from_fn(security_headers_middleware));

    let res = app
        .oneshot(Request::builder().uri("/ok").body(Body::empty()).unwrap())
        .await
        .unwrap();

    let h = res.headers();
    assert_eq!(h.get(header::X_CONTENT_TYPE_OPTIONS).unwrap(), "nosniff");
    assert_eq!(h.get(header::X_FRAME_OPTIONS).unwrap(), "DENY");
    assert_eq!(
        h.get(header::REFERRER_POLICY).unwrap(),
        "strict-origin-when-cross-origin"
    );
    assert_eq!(
        h.get("permissions-policy").unwrap(),
        "geolocation=(), camera=(), microphone=()"
    );
    assert_eq!(h.get("x-xss-protection").unwrap(), "0");
    assert_eq!(
        h.get("strict-transport-security").unwrap(),
        "max-age=63072000; includeSubDomains; preload"
    );
    assert_eq!(
        h.get("content-security-policy").unwrap(),
        "default-src 'none'; frame-ancestors 'none'"
    );
    assert_eq!(h.get("cross-origin-opener-policy").unwrap(), "same-origin");
    assert_eq!(
        h.get("cross-origin-resource-policy").unwrap(),
        "same-origin"
    );
    assert!(h.get("server").is_none());
}

#[test]
fn test_cookie_builders_http_only_and_secure_flags() {
    let cfg_prod = test_config(true, Some("auth.example.com"));
    let s = build_session_cookie(&cfg_prod, "at".to_string());
    assert_eq!(s.name(), "session_token");
    assert_eq!(s.http_only(), Some(true));
    assert_eq!(s.secure(), Some(true));
    assert_eq!(s.domain(), Some("auth.example.com"));

    let r = build_refresh_cookie(&cfg_prod, "rt".to_string());
    assert_eq!(r.name(), "refresh_token");
    assert_eq!(r.http_only(), Some(true));
    assert_eq!(r.secure(), Some(true));

    let c = build_csrf_cookie(&cfg_prod, "cs".to_string());
    assert_eq!(c.name(), "csrf_token");
    assert_eq!(c.http_only(), Some(false));
    assert_eq!(c.secure(), Some(true));

    let cfg_dev = test_config(false, None);
    let s_dev = build_session_cookie(&cfg_dev, "at".to_string());
    assert_ne!(s_dev.secure(), Some(true));
    assert_eq!(s_dev.domain(), None);
}

#[test]
fn test_attach_and_clear_auth_cookies() {
    let cfg = test_config(true, None);
    let jar = attach_auth_cookies(CookieJar::new(), &cfg, "at1".to_string(), "rt1".to_string());
    assert_eq!(jar.get("session_token").unwrap().value(), "at1");
    assert_eq!(jar.get("refresh_token").unwrap().value(), "rt1");
    assert!(!jar.get("csrf_token").unwrap().value().is_empty());

    let cleared = clear_auth_cookies(jar, &cfg);
    assert_eq!(cleared.get("session_token").unwrap().value(), "");
    assert_eq!(cleared.get("refresh_token").unwrap().value(), "");
    assert_eq!(
        cleared.get("session_token").unwrap().max_age(),
        Some(time::Duration::ZERO)
    );
}

macro_rules! slug_validation_test {
    ($name:ident, $slug:expr, $ok:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let res = validate_slug($slug);
            assert_eq!(res.is_ok(), $ok);
            if let Some(exp) = $expected {
                assert_eq!(res.unwrap(), exp);
            }
        }
    };
}

slug_validation_test!(
    test_slug_valid_normalizes,
    "  Acme-Auth-01 ",
    true,
    Some("acme-auth-01")
);
slug_validation_test!(test_slug_min_two_chars, "ab", true, Some("ab"));
slug_validation_test!(test_slug_too_short, "a", false, None::<&str>);
slug_validation_test!(test_slug_leading_hyphen, "-acme", false, None::<&str>);
slug_validation_test!(test_slug_trailing_hyphen, "acme-", false, None::<&str>);
slug_validation_test!(
    test_slug_underscore_rejected,
    "acme_auth",
    false,
    None::<&str>
);
slug_validation_test!(test_slug_space_rejected, "acme auth", false, None::<&str>);

#[test]
fn test_slug_too_long_rejected() {
    let long = "a".repeat(65);
    assert!(validate_slug(&long).is_err());
    let max_ok = "a".repeat(64);
    assert_eq!(validate_slug(&max_ok).unwrap(), max_ok);
}

macro_rules! domain_validation_test {
    ($name:ident, $kind:expr, $domain:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_domain_name($kind, $domain).is_ok(), $ok);
        }
    };
}

domain_validation_test!(
    test_domain_dev_localhost_port,
    EnvironmentKind::Development,
    "localhost:5173",
    true
);
domain_validation_test!(
    test_domain_dev_127_port,
    EnvironmentKind::Development,
    "127.0.0.1:8080",
    true
);
domain_validation_test!(
    test_domain_dev_public,
    EnvironmentKind::Development,
    "staging.signet.dev",
    true
);
domain_validation_test!(
    test_domain_prod_public,
    EnvironmentKind::Production,
    "Auth.Signet.Dev",
    true
);
domain_validation_test!(
    test_domain_prod_rejects_localhost,
    EnvironmentKind::Production,
    "localhost",
    false
);
domain_validation_test!(
    test_domain_prod_rejects_port,
    EnvironmentKind::Production,
    "auth.signet.dev:8443",
    false
);
domain_validation_test!(
    test_domain_prod_rejects_wildcard,
    EnvironmentKind::Production,
    "*.signet.dev",
    false
);
domain_validation_test!(
    test_domain_rejects_scheme,
    EnvironmentKind::Production,
    "https://signet.dev",
    false
);
domain_validation_test!(
    test_domain_rejects_path,
    EnvironmentKind::Production,
    "signet.dev/login",
    false
);
domain_validation_test!(
    test_domain_rejects_userinfo,
    EnvironmentKind::Production,
    "user@signet.dev",
    false
);

macro_rules! origin_validation_test {
    ($name:ident, $kind:expr, $origin:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_origin($kind, $origin).is_ok(), $ok);
        }
    };
}

origin_validation_test!(
    test_origin_dev_http_localhost,
    EnvironmentKind::Development,
    "http://localhost:5173/",
    true
);
origin_validation_test!(
    test_origin_dev_http_127,
    EnvironmentKind::Development,
    "http://127.0.0.1:3000",
    true
);
origin_validation_test!(
    test_origin_dev_rejects_non_local_http,
    EnvironmentKind::Development,
    "http://evil.com",
    false
);
origin_validation_test!(
    test_origin_prod_https_public,
    EnvironmentKind::Production,
    "https://app.signet.dev",
    true
);
origin_validation_test!(
    test_origin_prod_rejects_http,
    EnvironmentKind::Production,
    "http://app.signet.dev",
    false
);
origin_validation_test!(
    test_origin_prod_rejects_localhost,
    EnvironmentKind::Production,
    "https://localhost:3000",
    false
);
origin_validation_test!(
    test_origin_prod_rejects_path,
    EnvironmentKind::Production,
    "https://app.signet.dev/sub",
    false
);
origin_validation_test!(
    test_origin_prod_rejects_query,
    EnvironmentKind::Production,
    "https://app.signet.dev?x=1",
    false
);
origin_validation_test!(
    test_origin_prod_rejects_fragment,
    EnvironmentKind::Production,
    "https://app.signet.dev#top",
    false
);

macro_rules! redirect_uri_validation_test {
    ($name:ident, $kind:expr, $uri:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_redirect_uri($kind, $uri).is_ok(), $ok);
        }
    };
}

redirect_uri_validation_test!(
    test_redirect_dev_localhost,
    EnvironmentKind::Development,
    "http://localhost:5173/callback",
    true
);
redirect_uri_validation_test!(
    test_redirect_prod_https,
    EnvironmentKind::Production,
    "https://app.signet.dev/oauth/callback",
    true
);
redirect_uri_validation_test!(
    test_redirect_prod_rejects_http,
    EnvironmentKind::Production,
    "http://app.signet.dev/callback",
    false
);
redirect_uri_validation_test!(
    test_redirect_rejects_fragment,
    EnvironmentKind::Production,
    "https://app.signet.dev/cb#access_token=1",
    false
);
redirect_uri_validation_test!(
    test_redirect_rejects_userinfo,
    EnvironmentKind::Production,
    "https://app.signet.dev@evil.com/cb",
    false
);
redirect_uri_validation_test!(
    test_redirect_rejects_dotdot_traversal,
    EnvironmentKind::Production,
    "https://app.signet.dev/a/../b",
    false
);
redirect_uri_validation_test!(
    test_redirect_rejects_wildcard_host,
    EnvironmentKind::Production,
    "https://*.signet.dev/cb",
    false
);
redirect_uri_validation_test!(
    test_redirect_rejects_javascript_scheme,
    EnvironmentKind::Development,
    "javascript:alert(1)",
    false
);

#[test]
fn test_dns_verification_token_format_and_uniqueness() {
    let t1 = generate_dns_verification_token();
    let t2 = generate_dns_verification_token();
    assert!(t1.starts_with("auth-platform-verify="));
    assert_ne!(t1, t2);
}

macro_rules! rfc4648_base32_test {
    ($name:ident, $raw:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(base32_encode($raw), $expected);
            assert_eq!(base32_decode($expected).unwrap(), $raw);
        }
    };
}

rfc4648_base32_test!(test_base32_rfc_empty, b"", "");
rfc4648_base32_test!(test_base32_rfc_f, b"f", "MY");
rfc4648_base32_test!(test_base32_rfc_fo, b"fo", "MZXQ");
rfc4648_base32_test!(test_base32_rfc_foo, b"foo", "MZXW6");
rfc4648_base32_test!(test_base32_rfc_foob, b"foob", "MZXW6YQ");
rfc4648_base32_test!(test_base32_rfc_fooba, b"fooba", "MZXW6YTB");
rfc4648_base32_test!(test_base32_rfc_foobar, b"foobar", "MZXW6YTBOI");

#[test]
fn test_base32_decode_ignores_padding_hyphens_spaces_and_case() {
    let decoded = base32_decode("mzxw-6ytb oi==").unwrap();
    assert_eq!(decoded, b"foobar");
}

#[test]
fn test_base32_decode_rejects_invalid_digits() {
    assert!(base32_decode("MZXW0189").is_none());
    assert!(base32_decode("invalid!@#").is_none());
}

#[test]
fn test_totp_rfc6238_known_vector_timestamp_59() {
    let secret = b"12345678901234567890";
    assert_eq!(compute_totp_code(secret, 59), "287082");
}

#[test]
fn test_totp_rfc6238_known_vector_timestamp_1111111109() {
    let secret = b"12345678901234567890";
    assert_eq!(compute_totp_code(secret, 1111111109), "081804");
}

#[test]
fn test_totp_uri_encodes_issuer_and_email() {
    let uri = build_totp_uri("JBSWY3DPEHPK3PXP", "alice+tag@example.com", "Signet Auth");
    assert!(uri.starts_with("otpauth://totp/Signet%20Auth:alice%2Btag%40example.com?"));
    assert!(uri.contains("secret=JBSWY3DPEHPK3PXP"));
    assert!(uri.contains("issuer=Signet%20Auth"));
    assert!(uri.contains("algorithm=SHA1&digits=6&period=30"));
}

#[test]
fn test_totp_verify_window_and_invalid_lengths() {
    let secret = generate_totp_secret();
    let bytes = base32_decode(&secret).unwrap();
    let now = Utc::now().timestamp() as u64;
    let current = compute_totp_code(&bytes, now);
    let prev_step = compute_totp_code(&bytes, now.saturating_sub(30));

    assert!(verify_totp_code(&secret, &format!("  {current} "), 1));
    assert!(verify_totp_code(&secret, &prev_step, 1));
    assert!(!verify_totp_code(&secret, "12345", 1));
    assert!(!verify_totp_code(&secret, "1234567", 1));
    assert!(!verify_totp_code(&secret, "12a456", 1));
    assert!(!verify_totp_code("NOT*VALID*B32", &current, 1));
}

#[test]
fn test_backup_codes_format_ambiguity_exclusion_and_hash_normalization() {
    let codes = generate_backup_codes(20);
    assert_eq!(codes.len(), 20);
    for c in &codes {
        assert_eq!(c.len(), 9);
        assert_eq!(&c[4..5], "-");
        assert!(!c.contains('0'));
        assert!(!c.contains('1'));
        assert!(!c.contains('O'));
        assert!(!c.contains('I'));

        let h_raw = hash_backup_code(c);
        let h_lower = hash_backup_code(&c.to_lowercase());
        let h_no_dash = hash_backup_code(&format!(" {} ", c.replace('-', "")));
        assert_eq!(h_raw, h_lower);
        assert_eq!(h_raw, h_no_dash);
    }
}

#[test]
fn test_device_fingerprint_consistency_and_sensitivity() {
    let fp1 = compute_device_fingerprint(
        Some("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120.0"),
        Some("203.0.113.10"),
    );
    let fp2 = compute_device_fingerprint(
        Some("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120.0"),
        Some("203.0.113.10"),
    );
    let fp_other_ua =
        compute_device_fingerprint(Some("Mozilla/5.0 Firefox/120.0"), Some("203.0.113.10"));
    let fp_other_subnet = compute_device_fingerprint(
        Some("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120.0"),
        Some("198.51.100.10"),
    );
    assert_eq!(fp1, fp2);
    assert_ne!(fp1, fp_other_ua);
    assert_ne!(fp1, fp_other_subnet);
    assert_eq!(fp1.len(), 64);
}

#[test]
fn test_parse_device_details_chrome_macos() {
    let (name, device_type) = parse_device_details(Some(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
    ));
    assert_eq!(name, "Chrome on macOS");
    assert_eq!(device_type, "desktop");
}

#[test]
fn test_parse_device_details_edge_windows() {
    let (name, device_type) = parse_device_details(Some(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Edg/124.0.0.0",
    ));
    assert_eq!(name, "Microsoft Edge on Windows");
    assert_eq!(device_type, "desktop");
}

#[test]
fn test_parse_device_details_safari_ios() {
    let (name, device_type) = parse_device_details(Some(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1",
    ));
    assert_eq!(name, "Safari on iOS");
    assert_eq!(device_type, "mobile");
}

#[test]
fn test_parse_device_details_firefox_linux() {
    let (name, device_type) = parse_device_details(Some(
        "Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0",
    ));
    assert_eq!(name, "Firefox on Linux");
    assert_eq!(device_type, "desktop");
}

#[test]
fn test_parse_device_details_unknown_none() {
    let (name, device_type) = parse_device_details(None);
    assert_eq!(name, "Unknown Device");
    assert_eq!(device_type, "browser");
}

#[test]
fn test_ip_reputation_classifications() {
    let loopback = analyze_ip_reputation("127.0.0.1");
    assert_eq!(loopback.classification, "local_loopback");
    assert_eq!(loopback.score, 0);

    let private = analyze_ip_reputation("10.0.0.5");
    assert_eq!(private.classification, "private_network");
    assert_eq!(private.risk_level, "safe");

    let dc = analyze_ip_reputation("35.190.10.2");
    assert!(dc.is_datacenter);
    assert_eq!(dc.classification, "cloud_datacenter");

    let vpn = analyze_ip_reputation("185.220.101.4");
    assert!(vpn.is_vpn_proxy);
    assert_eq!(vpn.risk_level, "moderate");

    let tor = analyze_ip_reputation("198.51.100.2");
    assert!(tor.is_tor);
    assert_eq!(tor.risk_level, "severe");

    let res = analyze_ip_reputation("73.162.10.55");
    assert_eq!(res.classification, "residential_isp");
    assert_eq!(res.risk_level, "safe");
}

#[test]
fn test_haversine_distance_and_impossible_travel() {
    let km = haversine_distance_km(37.7749, -122.4194, 51.5074, -0.1278);
    assert!(km > 8500.0 && km < 8700.0);

    let t1 = Utc::now() - Duration::hours(1);
    let t2 = Utc::now();
    let flagged =
        detect_impossible_travel(Some((37.7749, -122.4194)), t1, Some((51.5074, -0.1278)), t2);
    assert!(flagged.is_some());

    let t_slow_prev = Utc::now() - Duration::hours(15);
    assert!(detect_impossible_travel(
        Some((37.7749, -122.4194)),
        t_slow_prev,
        Some((51.5074, -0.1278)),
        t2
    )
    .is_none());

    assert!(detect_impossible_travel(None, t1, Some((51.5074, -0.1278)), t2).is_none());
}

macro_rules! domain_matrix_edge_test {
    ($name:ident, $kind:expr, $val:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_domain_name($kind, $val).is_ok(), $ok);
        }
    };
}

domain_matrix_edge_test!(
    test_domain_dev_uppercase_localhost,
    EnvironmentKind::Development,
    "LocalHost:3000",
    true
);
domain_matrix_edge_test!(
    test_domain_dev_custom_port_non_local_rejected,
    EnvironmentKind::Development,
    "example.com:3000",
    false
);
domain_matrix_edge_test!(
    test_domain_dev_invalid_port_zero_rejected,
    EnvironmentKind::Development,
    "localhost:0",
    false
);
domain_matrix_edge_test!(
    test_domain_dev_invalid_port_alpha_rejected,
    EnvironmentKind::Development,
    "localhost:abc",
    false
);
domain_matrix_edge_test!(
    test_domain_prod_rejects_127,
    EnvironmentKind::Production,
    "127.0.0.1",
    false
);
domain_matrix_edge_test!(
    test_domain_prod_rejects_0000,
    EnvironmentKind::Production,
    "0.0.0.0",
    false
);
domain_matrix_edge_test!(
    test_domain_prod_rejects_trailing_dot_empty_label,
    EnvironmentKind::Production,
    "app..example.com",
    false
);
domain_matrix_edge_test!(
    test_domain_prod_rejects_leading_hyphen_label,
    EnvironmentKind::Production,
    "-bad.example.com",
    false
);
domain_matrix_edge_test!(
    test_domain_prod_allows_multi_subdomain,
    EnvironmentKind::Production,
    "auth.us-east.signet.dev",
    true
);

macro_rules! origin_matrix_edge_test {
    ($name:ident, $kind:expr, $val:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_origin($kind, $val).is_ok(), $ok);
        }
    };
}

origin_matrix_edge_test!(
    test_origin_dev_https_public,
    EnvironmentKind::Development,
    "https://staging.example.com",
    true
);
origin_matrix_edge_test!(
    test_origin_dev_https_localhost_port,
    EnvironmentKind::Development,
    "https://localhost:5173",
    true
);
origin_matrix_edge_test!(
    test_origin_dev_rejects_ftp,
    EnvironmentKind::Development,
    "ftp://localhost:21",
    false
);
origin_matrix_edge_test!(
    test_origin_prod_rejects_wildcard_sub,
    EnvironmentKind::Production,
    "https://*.signet.dev",
    false
);
origin_matrix_edge_test!(
    test_origin_prod_rejects_userinfo,
    EnvironmentKind::Production,
    "https://user@signet.dev",
    false
);
origin_matrix_edge_test!(
    test_origin_prod_rejects_127,
    EnvironmentKind::Production,
    "https://127.0.0.1:3000",
    false
);
origin_matrix_edge_test!(
    test_origin_prod_allows_custom_port,
    EnvironmentKind::Production,
    "https://app.signet.dev:8443",
    true
);

macro_rules! redirect_matrix_edge_test {
    ($name:ident, $kind:expr, $val:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_redirect_uri($kind, $val).is_ok(), $ok);
        }
    };
}

redirect_matrix_edge_test!(
    test_redirect_dev_rejects_custom_scheme,
    EnvironmentKind::Development,
    "myapp://oauth/callback",
    false
);
redirect_matrix_edge_test!(
    test_redirect_prod_rejects_data_scheme,
    EnvironmentKind::Production,
    "data:text/html,<script>1</script>",
    false
);
redirect_matrix_edge_test!(
    test_redirect_prod_rejects_vbscript,
    EnvironmentKind::Production,
    "vbscript:msgbox(1)",
    false
);
redirect_matrix_edge_test!(
    test_redirect_prod_rejects_spaces,
    EnvironmentKind::Production,
    "https://app.signet.dev/call back",
    false
);
redirect_matrix_edge_test!(
    test_redirect_prod_rejects_dot_segment,
    EnvironmentKind::Production,
    "https://app.signet.dev/a/./cb",
    false
);
redirect_matrix_edge_test!(
    test_redirect_prod_allows_query_params,
    EnvironmentKind::Production,
    "https://app.signet.dev/cb?source=oidc",
    true
);

macro_rules! totp_drift_step_test {
    ($name:ident, $offset_secs:expr, $tol:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let secret = generate_totp_secret();
            let raw = base32_decode(&secret).unwrap();
            let now = Utc::now().timestamp();
            let target = (now + $offset_secs).max(0) as u64;
            let code = compute_totp_code(&raw, target);
            let current = compute_totp_code(&raw, now.max(0) as u64);
            if code != current {
                assert_eq!(verify_totp_code(&secret, &code, $tol), $expected);
            }
        }
    };
}

totp_drift_step_test!(test_totp_drift_plus_30_accepted_at_tol_1, 30, 1, true);
totp_drift_step_test!(test_totp_drift_minus_30_accepted_at_tol_1, -30, 1, true);
totp_drift_step_test!(test_totp_drift_plus_120_rejected_at_tol_1, 120, 1, false);
totp_drift_step_test!(test_totp_drift_minus_120_rejected_at_tol_1, -120, 1, false);
totp_drift_step_test!(test_totp_drift_plus_60_accepted_at_tol_2, 60, 2, true);

macro_rules! ua_parser_test {
    ($name:ident, $ua:expr, $expected_name:expr, $expected_type:expr) => {
        #[test]
        fn $name() {
            let (name, dtype) = parse_device_details(Some($ua));
            assert_eq!(name, $expected_name);
            assert_eq!(dtype, $expected_type);
        }
    };
}

ua_parser_test!(
    test_ua_android_chrome_mobile,
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/125.0.0.0 Mobile Safari/537.36",
    "Chrome on Android",
    "mobile"
);
ua_parser_test!(
    test_ua_ipad_safari_tablet,
    "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Version/17.0 Safari/605.1.15",
    "Safari on iOS",
    "tablet"
);
ua_parser_test!(
    test_ua_curl_custom_desktop,
    "curl/8.4.0",
    "Web Browser on Unknown OS",
    "desktop"
);
ua_parser_test!(
    test_ua_windows_firefox_desktop,
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
    "Firefox on Windows",
    "desktop"
);

macro_rules! ip_rep_test {
    ($name:ident, $ip:expr, $expected_class:expr, $expected_risk:expr) => {
        #[test]
        fn $name() {
            let rep = analyze_ip_reputation($ip);
            assert_eq!(rep.classification, $expected_class);
            assert_eq!(rep.risk_level, $expected_risk);
        }
    };
}

ip_rep_test!(
    test_ip_rep_192_168,
    "192.168.1.55",
    "private_network",
    "safe"
);
ip_rep_test!(test_ip_rep_172_16, "172.16.0.99", "private_network", "safe");
ip_rep_test!(test_ip_rep_ipv6_loopback, "::1", "local_loopback", "safe");
ip_rep_test!(test_ip_rep_aws_54, "54.210.12.5", "cloud_datacenter", "low");
ip_rep_test!(test_ip_rep_gcp_34, "34.100.12.5", "cloud_datacenter", "low");
ip_rep_test!(
    test_ip_rep_vpn_194,
    "194.26.135.1",
    "commercial_vpn",
    "moderate"
);

#[test]
fn test_impossible_travel_same_location_not_flagged() {
    let t1 = Utc::now() - Duration::minutes(1);
    let t2 = Utc::now();
    assert!(detect_impossible_travel(
        Some((37.7749, -122.4194)),
        t1,
        Some((37.7750, -122.4195)),
        t2
    )
    .is_none());
}

#[test]
fn test_impossible_travel_beyond_24h_ignored() {
    let t1 = Utc::now() - Duration::hours(26);
    let t2 = Utc::now();
    assert!(detect_impossible_travel(
        Some((37.7749, -122.4194)),
        t1,
        Some((-33.8688, 151.2093)),
        t2
    )
    .is_none());
}

macro_rules! resolve_cidr_mask_test {
    ($name:ident, $cidr:expr, $peer:expr, $xff:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let trusted = parse_trusted_proxy_ranges($cidr).unwrap();
            let mut headers = HeaderMap::new();
            headers.insert("x-forwarded-for", HeaderValue::from_static($xff));
            let res = resolve_client_ip(&headers, $peer.parse().unwrap(), &trusted).unwrap();
            assert_eq!(res, $expected.parse::<IpAddr>().unwrap());
        }
    };
}

resolve_cidr_mask_test!(
    test_proxy_mask_slash_24_strips_edge_proxy,
    "192.168.10.0/24",
    "192.168.10.25",
    "198.51.100.5, 192.168.10.2",
    "198.51.100.5"
);
resolve_cidr_mask_test!(
    test_proxy_mask_slash_24_untrusted_adjacent_subnet,
    "192.168.10.0/24",
    "192.168.11.25",
    "198.51.100.5",
    "192.168.11.25"
);
resolve_cidr_mask_test!(
    test_proxy_mask_slash_32_exact_match,
    "172.20.0.5/32",
    "172.20.0.5",
    "203.0.113.100",
    "203.0.113.100"
);
resolve_cidr_mask_test!(
    test_proxy_mask_multi_tier_cdn_alb,
    "10.0.0.0/8, 172.16.0.0/12, 192.0.2.0/24",
    "10.1.2.3",
    "9.9.9.9, 198.51.100.7, 192.0.2.88, 172.16.0.9",
    "198.51.100.7"
);
resolve_cidr_mask_test!(
    test_proxy_mask_ipv6_slash_48,
    "2001:db8:abcd::/48",
    "2001:db8:abcd::1",
    "2606:4700::1111",
    "2606:4700::1111"
);

#[test]
fn test_resolve_client_ip_exact_32_hops_allowed() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let mut hops = vec!["10.0.0.2"; 31];
    hops.insert(0, "198.51.100.200");
    let mut headers = HeaderMap::new();
    headers.insert(
        "x-forwarded-for",
        HeaderValue::from_str(&hops.join(", ")).unwrap(),
    );
    assert_eq!(
        resolve_client_ip(&headers, peer, &trusted).unwrap(),
        "198.51.100.200".parse::<IpAddr>().unwrap()
    );
}

#[test]
fn test_resolve_client_ip_without_xff_returns_peer() {
    let peer: IpAddr = "10.0.0.1".parse().unwrap();
    let trusted = parse_trusted_proxy_ranges("10.0.0.0/8").unwrap();
    let headers = HeaderMap::new();
    assert_eq!(resolve_client_ip(&headers, peer, &trusted).unwrap(), peer);
}

macro_rules! slug_edge_matrix_test {
    ($name:ident, $slug:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_slug($slug).is_ok(), $ok);
        }
    };
}

slug_edge_matrix_test!(test_slug_digits_only, "1234", true);
slug_edge_matrix_test!(test_slug_internal_double_hyphen, "a--b", true);
slug_edge_matrix_test!(test_slug_upper_normalizes, "MY-ORG", true);
slug_edge_matrix_test!(test_slug_empty_rejected, "", false);
slug_edge_matrix_test!(test_slug_whitespace_rejected, "   ", false);
slug_edge_matrix_test!(test_slug_dot_rejected, "app.v1", false);
slug_edge_matrix_test!(test_slug_slash_rejected, "app/v1", false);

macro_rules! haversine_city_pair_test {
    ($name:ident, $lat1:expr, $lon1:expr, $lat2:expr, $lon2:expr, $min_km:expr, $max_km:expr) => {
        #[test]
        fn $name() {
            let d = haversine_distance_km($lat1, $lon1, $lat2, $lon2);
            assert!(($min_km..=$max_km).contains(&d));
        }
    };
}

haversine_city_pair_test!(test_geo_zero_distance, 0.0, 0.0, 0.0, 0.0, 0.0, 0.001);
haversine_city_pair_test!(
    test_geo_nyc_to_la,
    40.7128,
    -74.0060,
    34.0522,
    -118.2437,
    3900.0,
    4000.0
);
haversine_city_pair_test!(
    test_geo_tokyo_to_sydney,
    35.6762,
    139.6503,
    -33.8688,
    151.2093,
    7750.0,
    7900.0
);
haversine_city_pair_test!(
    test_geo_paris_to_berlin,
    48.8566,
    2.3522,
    52.5200,
    13.4050,
    850.0,
    920.0
);
