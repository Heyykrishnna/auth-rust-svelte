use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{Duration, Utc};
use opentelemetry::trace::TraceContextExt;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

use auth_api::config::AppConfig;
use auth_api::middleware::tracing::{
    classify_plane, extract_context_from_traceparent, redact_sensitive_json, redact_sensitive_text,
};
use auth_api::models::{EnrollmentPolicy, EnvironmentKind};
use auth_api::services::analytics::{compute_webhook_success_rate, AnalyticsWindow};
use auth_api::services::credentials::{
    constant_time_hash_eq, generate_publishable_key, generate_secret_key,
    key_matches_environment_kind, publishable_prefix, secret_prefix, validate_secret_scopes,
    ALLOWED_SECRET_SCOPES,
};
use auth_api::services::metrics::{
    is_safe_metric_label, DOCUMENTED_METRIC_NAMES, FORBIDDEN_HIGH_CARDINALITY_LABELS,
};
use auth_api::services::oidc_provider::{
    build_clear_sso_cookie, build_discovery_document, build_sso_session_cookie,
    evaluate_sso_policy, sso_cookie_name, verify_pkce_s256, SsoPolicyDecision, SsoPolicyInput,
    DEV_SSO_COOKIE_NAME, PROD_SSO_COOKIE_NAME,
};
use auth_api::services::organizations::{
    ensure_not_last_owner, evaluate_scoped_permission, generate_invitation_token,
    hash_invitation_token, validate_org_slug, validate_permission_slug,
};
use auth_api::services::webhooks::{
    build_signature_header, compute_next_retry_delay_secs, compute_v1_signature,
    generate_webhook_signing_secret, is_blocked_ip, is_blocked_ipv4, is_blocked_ipv6,
    is_permanent_4xx, validate_webhook_url, verify_signature_header,
};

fn sso_base_input() -> SsoPolicyInput {
    SsoPolicyInput {
        has_active_sso_session: true,
        sso_authenticated_at: Some(Utc::now() - Duration::minutes(5)),
        sso_amr: vec!["pwd".to_string()],
        user_active: true,
        user_email_verified: true,
        existing_membership_status: Some("active".to_string()),
        enrollment_policy: EnrollmentPolicy::AutoJoin,
        require_email_verification: true,
        require_mfa: false,
        prompt: None,
        max_age: None,
        now: Utc::now(),
    }
}

fn oidc_test_config(secure: bool) -> AppConfig {
    AppConfig {
        host: "127.0.0.1".to_string(),
        port: 8080,
        database_url: "postgres://localhost/test".to_string(),
        db_max_connections: 2,
        redis_url: "redis://127.0.0.1:6399".to_string(),
        jwt_secret: "secret_minimum_32_characters_long_abc".to_string(),
        issuer_url: "https://idp.signet.dev/".to_string(),
        signing_key_kek: "kek_minimum_32_characters_long_abcde".to_string(),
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
        cors_origins: vec![],
        cookie_secure: secure,
        cookie_domain: None,
        otel_exporter_otlp_endpoint: "http://localhost:4317".to_string(),
        otel_service_name: "auth-api".to_string(),
        otel_service_version: "0.1.0".to_string(),
        smtp_host: None,
        smtp_port: 587,
        smtp_user: None,
        smtp_pass: None,
        smtp_from: "Auth <no-reply@example.com>".to_string(),
        smtp_from_name: "Auth".to_string(),
    }
}

#[test]
fn test_sso_policy_active_member_issues_code() {
    let input = sso_base_input();
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::IssueCode);
}

#[test]
fn test_sso_policy_suspended_member_denied() {
    let mut input = sso_base_input();
    input.existing_membership_status = Some("suspended".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "access_denied",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_inactive_global_user_denied() {
    let mut input = sso_base_input();
    input.user_active = false;
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "access_denied",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_prompt_login_forces_reauth_even_with_active_session() {
    let mut input = sso_base_input();
    input.prompt = Some("login".to_string());
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::RequireLogin);
}

#[test]
fn test_sso_policy_prompt_none_without_sso_returns_login_required() {
    let mut input = sso_base_input();
    input.has_active_sso_session = false;
    input.sso_authenticated_at = None;
    input.prompt = Some("none".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "login_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_no_session_requires_login() {
    let mut input = sso_base_input();
    input.has_active_sso_session = false;
    input.sso_authenticated_at = None;
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::RequireLogin);
}

#[test]
fn test_sso_policy_max_age_zero_requires_login() {
    let mut input = sso_base_input();
    input.max_age = Some(0);
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::RequireLogin);
}

#[test]
fn test_sso_policy_max_age_expired_with_prompt_none_errors() {
    let mut input = sso_base_input();
    input.sso_authenticated_at = Some(Utc::now() - Duration::minutes(30));
    input.max_age = Some(60);
    input.prompt = Some("none".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "login_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_require_mfa_without_mfa_amr_requires_login() {
    let mut input = sso_base_input();
    input.require_mfa = true;
    input.sso_amr = vec!["pwd".to_string()];
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::RequireLogin);
}

#[test]
fn test_sso_policy_require_mfa_satisfied_by_mfa_or_webauthn() {
    let mut input = sso_base_input();
    input.require_mfa = true;
    input.sso_amr = vec!["pwd".to_string(), "mfa".to_string()];
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::IssueCode);

    input.sso_amr = vec!["webauthn".to_string()];
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::IssueCode);
}

#[test]
fn test_sso_policy_unverified_email_when_required_reauthenticates_or_errors_prompt_none() {
    let mut input = sso_base_input();
    input.require_email_verification = true;
    input.user_email_verified = false;
    assert_eq!(evaluate_sso_policy(&input), SsoPolicyDecision::RequireLogin);

    input.prompt = Some("none".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "interaction_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_new_user_auto_join_issues_code() {
    let mut input = sso_base_input();
    input.existing_membership_status = None;
    input.enrollment_policy = EnrollmentPolicy::AutoJoin;
    assert_eq!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::AutoJoinAndIssueCode
    );
}

#[test]
fn test_sso_policy_new_user_consent_required_prompts_consent() {
    let mut input = sso_base_input();
    input.existing_membership_status = None;
    input.enrollment_policy = EnrollmentPolicy::ConsentRequired;
    assert_eq!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::RequireConsent
    );
}

#[test]
fn test_sso_policy_new_user_consent_required_with_prompt_none_errors() {
    let mut input = sso_base_input();
    input.existing_membership_status = None;
    input.enrollment_policy = EnrollmentPolicy::ConsentRequired;
    input.prompt = Some("none".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "consent_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_new_user_invite_only_denied() {
    let mut input = sso_base_input();
    input.existing_membership_status = None;
    input.enrollment_policy = EnrollmentPolicy::InviteOnly;
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "access_denied",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_prompt_consent_on_existing_member_forces_consent() {
    let mut input = sso_base_input();
    input.prompt = Some("consent".to_string());
    assert_eq!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::RequireConsent
    );
}

#[test]
fn test_pkce_s256_valid_verifier_and_challenge() {
    let verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    let mut hasher = Sha256::new();
    hasher.update(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(hasher.finalize());
    assert!(verify_pkce_s256(verifier, &challenge));
    assert!(!verify_pkce_s256(verifier, "wrong-challenge"));
}

#[test]
fn test_pkce_s256_enforces_rfc7636_length_and_charset() {
    let too_short = "a".repeat(42);
    let too_long = "a".repeat(129);
    let invalid_chars = format!("{}!", "a".repeat(43));

    for bad in [&too_short, &too_long, &invalid_chars] {
        let mut h = Sha256::new();
        h.update(bad.as_bytes());
        let ch = URL_SAFE_NO_PAD.encode(h.finalize());
        assert!(!verify_pkce_s256(bad, &ch));
    }

    let exact_128 = "a".repeat(128);
    let mut h = Sha256::new();
    h.update(exact_128.as_bytes());
    let ch = URL_SAFE_NO_PAD.encode(h.finalize());
    assert!(verify_pkce_s256(&exact_128, &ch));
}

#[test]
fn test_oidc_discovery_document_strips_trailing_slash_and_exposes_endpoints() {
    let cfg = oidc_test_config(true);
    let doc = build_discovery_document(&cfg);
    assert_eq!(doc.issuer, "https://idp.signet.dev");
    assert_eq!(
        doc.authorization_endpoint,
        "https://idp.signet.dev/oauth2/authorize"
    );
    assert_eq!(doc.token_endpoint, "https://idp.signet.dev/oauth2/token");
    assert_eq!(
        doc.userinfo_endpoint,
        "https://idp.signet.dev/oauth2/userinfo"
    );
    assert_eq!(doc.jwks_uri, "https://idp.signet.dev/.well-known/jwks.json");
    assert_eq!(
        doc.end_session_endpoint,
        "https://idp.signet.dev/oauth2/logout"
    );
    assert_eq!(
        doc.revocation_endpoint,
        "https://idp.signet.dev/oauth2/revoke"
    );
    assert_eq!(doc.code_challenge_methods_supported, vec!["S256"]);
    assert_eq!(doc.id_token_signing_alg_values_supported, vec!["ES256"]);
}

#[test]
fn test_sso_cookies_dev_and_prod_names() {
    let dev_cfg = oidc_test_config(false);
    assert_eq!(sso_cookie_name(&dev_cfg), DEV_SSO_COOKIE_NAME);
    let dev_cookie = build_sso_session_cookie(&dev_cfg, "tok".to_string());
    assert_eq!(dev_cookie.name(), DEV_SSO_COOKIE_NAME);
    assert_ne!(dev_cookie.secure(), Some(true));

    let prod_cfg = oidc_test_config(true);
    assert_eq!(sso_cookie_name(&prod_cfg), PROD_SSO_COOKIE_NAME);
    let prod_cookie = build_sso_session_cookie(&prod_cfg, "tok".to_string());
    assert_eq!(prod_cookie.name(), PROD_SSO_COOKIE_NAME);
    assert_eq!(prod_cookie.secure(), Some(true));

    let cleared = build_clear_sso_cookie(&prod_cfg);
    assert_eq!(cleared.name(), PROD_SSO_COOKIE_NAME);
    assert_eq!(cleared.value(), "");
    assert_eq!(cleared.max_age(), Some(time::Duration::ZERO));
}

#[test]
fn test_webhook_secret_generation_and_hmac_dual_secret_verification() {
    let sec1 = generate_webhook_signing_secret();
    let sec2 = generate_webhook_signing_secret();
    assert!(sec1.starts_with("whsec_"));
    assert_ne!(sec1, sec2);

    let now = 1_700_000_000i64;
    let body = br#"{"event_type":"user.created"}"#;
    let sig_header = build_signature_header(&[&sec1, &sec2], now, body);
    assert!(sig_header.contains(','));

    assert!(verify_signature_header(&sig_header, &[&sec1], now, body, now, 300).is_ok());
    assert!(verify_signature_header(&sig_header, &[&sec2], now, body, now, 300).is_ok());
    assert!(verify_signature_header(&sig_header, &["whsec_other"], now, body, now, 300).is_err());
    assert!(verify_signature_header(&sig_header, &[&sec1], now, b"tampered", now, 300).is_err());
    assert!(verify_signature_header(&sig_header, &[&sec1], now - 500, body, now, 300).is_err());
    assert!(verify_signature_header("invalid-format", &[&sec1], now, body, now, 300).is_err());
    let single = compute_v1_signature(&sec1, now, body);
    assert!(single.starts_with("v1="));
}

macro_rules! ssrf_ipv4_test {
    ($name:ident, $octets:expr, $allow_loop:expr, $blocked:expr) => {
        #[test]
        fn $name() {
            assert_eq!(
                is_blocked_ipv4(Ipv4Addr::from($octets), $allow_loop),
                $blocked
            );
        }
    };
}

ssrf_ipv4_test!(
    test_ssrf_v4_loopback_blocked_in_prod,
    [127, 0, 0, 1],
    false,
    true
);
ssrf_ipv4_test!(
    test_ssrf_v4_loopback_allowed_in_dev,
    [127, 0, 0, 1],
    true,
    false
);
ssrf_ipv4_test!(
    test_ssrf_v4_metadata_169_254,
    [169, 254, 169, 254],
    true,
    true
);
ssrf_ipv4_test!(test_ssrf_v4_private_10, [10, 0, 0, 1], true, true);
ssrf_ipv4_test!(test_ssrf_v4_private_172_16, [172, 16, 0, 1], true, true);
ssrf_ipv4_test!(test_ssrf_v4_private_192_168, [192, 168, 1, 1], true, true);
ssrf_ipv4_test!(test_ssrf_v4_cgnat_100_64, [100, 64, 0, 1], false, true);
ssrf_ipv4_test!(test_ssrf_v4_benchmark_198_18, [198, 18, 0, 1], false, true);
ssrf_ipv4_test!(test_ssrf_v4_unspecified_zero, [0, 0, 0, 0], true, true);
ssrf_ipv4_test!(test_ssrf_v4_reserved_240, [240, 0, 0, 1], false, true);
ssrf_ipv4_test!(test_ssrf_v4_public_cloudflare, [1, 1, 1, 1], false, false);
ssrf_ipv4_test!(test_ssrf_v4_public_93, [93, 184, 216, 34], false, false);

macro_rules! ssrf_ipv6_test {
    ($name:ident, $addr:expr, $allow_loop:expr, $blocked:expr) => {
        #[test]
        fn $name() {
            let v6: Ipv6Addr = $addr.parse().unwrap();
            assert_eq!(is_blocked_ipv6(v6, $allow_loop), $blocked);
            assert_eq!(is_blocked_ip(IpAddr::V6(v6), $allow_loop), $blocked);
        }
    };
}

ssrf_ipv6_test!(test_ssrf_v6_loopback_blocked_in_prod, "::1", false, true);
ssrf_ipv6_test!(test_ssrf_v6_loopback_allowed_in_dev, "::1", true, false);
ssrf_ipv6_test!(test_ssrf_v6_ula_fc00, "fc00::1", false, true);
ssrf_ipv6_test!(test_ssrf_v6_ula_fd12, "fd12:3456::1", false, true);
ssrf_ipv6_test!(test_ssrf_v6_link_local_fe80, "fe80::1", false, true);
ssrf_ipv6_test!(
    test_ssrf_v6_v4mapped_metadata,
    "::ffff:169.254.169.254",
    true,
    true
);
ssrf_ipv6_test!(test_ssrf_v6_v4mapped_public, "::ffff:8.8.8.8", false, false);
ssrf_ipv6_test!(
    test_ssrf_v6_public_2606,
    "2606:4700:4700::1111",
    false,
    false
);

macro_rules! webhook_url_policy_test {
    ($name:ident, $url:expr, $kind:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_webhook_url($url, $kind).is_ok(), $ok);
        }
    };
}

webhook_url_policy_test!(
    test_webhook_url_prod_https_public,
    "https://hooks.example.com/signet",
    EnvironmentKind::Production,
    true
);
webhook_url_policy_test!(
    test_webhook_url_prod_rejects_http,
    "http://hooks.example.com/signet",
    EnvironmentKind::Production,
    false
);
webhook_url_policy_test!(
    test_webhook_url_prod_rejects_localhost,
    "https://localhost:8080/hook",
    EnvironmentKind::Production,
    false
);
webhook_url_policy_test!(
    test_webhook_url_prod_rejects_metadata_google,
    "https://metadata.google.internal/computeMetadata",
    EnvironmentKind::Production,
    false
);
webhook_url_policy_test!(
    test_webhook_url_prod_rejects_dot_internal,
    "https://vault.internal/hook",
    EnvironmentKind::Production,
    false
);
webhook_url_policy_test!(
    test_webhook_url_prod_rejects_userinfo,
    "https://user:pass@hooks.example.com/hook",
    EnvironmentKind::Production,
    false
);
webhook_url_policy_test!(
    test_webhook_url_dev_allows_http_localhost,
    "http://localhost:4000/webhooks",
    EnvironmentKind::Development,
    true
);
webhook_url_policy_test!(
    test_webhook_url_dev_allows_http_127,
    "http://127.0.0.1:4000/webhooks",
    EnvironmentKind::Development,
    true
);
webhook_url_policy_test!(
    test_webhook_url_dev_rejects_http_public,
    "http://hooks.example.com/webhooks",
    EnvironmentKind::Development,
    false
);
webhook_url_policy_test!(
    test_webhook_url_rejects_file_scheme,
    "file:///etc/passwd",
    EnvironmentKind::Development,
    false
);

#[test]
fn test_webhook_retry_classification_and_backoff_bounds() {
    assert!(!is_permanent_4xx(Some(429)));
    assert!(!is_permanent_4xx(Some(408)));
    assert!(is_permanent_4xx(Some(400)));
    assert!(is_permanent_4xx(Some(404)));
    assert!(is_permanent_4xx(Some(410)));
    assert!(!is_permanent_4xx(Some(500)));
    assert!(!is_permanent_4xx(None));

    assert!(compute_next_retry_delay_secs(1, false).is_some());
    assert!(compute_next_retry_delay_secs(8, false).is_some());
    assert!(compute_next_retry_delay_secs(9, false).is_none());

    assert!(compute_next_retry_delay_secs(1, true).is_some());
    assert!(compute_next_retry_delay_secs(3, true).is_some());
    assert!(compute_next_retry_delay_secs(4, true).is_none());
}

macro_rules! org_slug_test {
    ($name:ident, $slug:expr, $ok:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let res = validate_org_slug($slug);
            assert_eq!(res.is_ok(), $ok);
            if let Some(exp) = $expected {
                assert_eq!(res.unwrap(), exp);
            }
        }
    };
}

org_slug_test!(
    test_org_slug_valid,
    "  Engineering-Core ",
    true,
    Some("engineering-core")
);
org_slug_test!(test_org_slug_short_rejected, "a", false, None::<&str>);
org_slug_test!(
    test_org_slug_leading_dash_rejected,
    "-eng",
    false,
    None::<&str>
);
org_slug_test!(
    test_org_slug_trailing_dash_rejected,
    "eng-",
    false,
    None::<&str>
);
org_slug_test!(
    test_org_slug_symbol_rejected,
    "eng$ops",
    false,
    None::<&str>
);

macro_rules! perm_slug_test {
    ($name:ident, $slug:expr, $ok:expr) => {
        #[test]
        fn $name() {
            assert_eq!(validate_permission_slug($slug).is_ok(), $ok);
        }
    };
}

perm_slug_test!(test_perm_slug_valid_colon, "org:billing:manage", true);
perm_slug_test!(
    test_perm_slug_valid_dot_underscore,
    "users.profile_read-all",
    true
);
perm_slug_test!(test_perm_slug_too_short, "ab", false);
perm_slug_test!(test_perm_slug_must_start_with_letter, "1admin:read", false);
perm_slug_test!(test_perm_slug_rejects_spaces, "org read", false);
perm_slug_test!(test_perm_slug_rejects_wildcard_star, "org:*", false);

#[test]
fn test_invitation_token_and_hash() {
    let t1 = generate_invitation_token();
    let t2 = generate_invitation_token();
    assert!(t1.starts_with("orginv_"));
    assert_ne!(t1, t2);
    let h1 = hash_invitation_token(&t1);
    assert_eq!(h1.len(), 64);
    assert_eq!(h1, hash_invitation_token(&t1));
    assert_ne!(h1, hash_invitation_token(&t2));
}

#[test]
fn test_scoped_permission_evaluation_matrix() {
    let app_perms = vec!["app:settings".to_string()];
    let org_perms = vec!["org:invoices:read".to_string()];

    assert!(evaluate_scoped_permission(
        &app_perms,
        &org_perms,
        None,
        None,
        "app:settings"
    ));
    assert!(evaluate_scoped_permission(
        &app_perms,
        &org_perms,
        Some("org_1"),
        Some("org_1"),
        "org:invoices:read"
    ));
    assert!(!evaluate_scoped_permission(
        &app_perms,
        &org_perms,
        Some("org_1"),
        Some("org_2"),
        "org:invoices:read"
    ));
    assert!(evaluate_scoped_permission(
        &app_perms,
        &org_perms,
        Some("org_1"),
        None,
        "org:invoices:read"
    ));
    assert!(!evaluate_scoped_permission(
        &app_perms,
        &org_perms,
        None,
        Some("org_1"),
        "org:invoices:read"
    ));
}

#[test]
fn test_ensure_not_last_owner_guard() {
    assert!(ensure_not_last_owner(true, false, 1).is_err());
    assert!(ensure_not_last_owner(true, false, 0).is_err());
    assert!(ensure_not_last_owner(true, false, 2).is_ok());
    assert!(ensure_not_last_owner(true, true, 1).is_ok());
    assert!(ensure_not_last_owner(false, false, 1).is_ok());
}

#[test]
fn test_credentials_generation_prefixes_and_constant_time() {
    assert_eq!(publishable_prefix(EnvironmentKind::Development), "pk_test_");
    assert_eq!(publishable_prefix(EnvironmentKind::Production), "pk_live_");
    assert_eq!(secret_prefix(EnvironmentKind::Development), "sk_test_");
    assert_eq!(secret_prefix(EnvironmentKind::Production), "sk_live_");

    let (_, pk_dev) = generate_publishable_key(EnvironmentKind::Development);
    assert!(key_matches_environment_kind(
        &pk_dev,
        EnvironmentKind::Development
    ));
    assert!(!key_matches_environment_kind(
        &pk_dev,
        EnvironmentKind::Production
    ));

    let sk_prod = generate_secret_key(EnvironmentKind::Production);
    assert!(key_matches_environment_kind(
        &sk_prod.plaintext,
        EnvironmentKind::Production
    ));
    assert!(!key_matches_environment_kind(
        &sk_prod.plaintext,
        EnvironmentKind::Development
    ));
    assert!(constant_time_hash_eq(&sk_prod.hash, &sk_prod.hash));
    assert!(!constant_time_hash_eq(&sk_prod.hash, "short"));

    let normalized = validate_secret_scopes(&[
        " users:read ".to_string(),
        "orgs:manage".to_string(),
        "users:read".to_string(),
    ])
    .unwrap();
    assert_eq!(normalized, vec!["users:read", "orgs:manage"]);
    assert_eq!(
        validate_secret_scopes(&["*".to_string()]).unwrap(),
        vec!["*"]
    );
    assert!(validate_secret_scopes(&[]).is_err());
    assert!(validate_secret_scopes(&["bogus:scope".to_string()]).is_err());
    assert!(ALLOWED_SECRET_SCOPES.contains(&"sync:read"));
}

#[test]
fn test_analytics_windows_and_webhook_success_rate() {
    assert_eq!(AnalyticsWindow::parse(Some("24h")).unwrap().as_str(), "24h");
    assert_eq!(AnalyticsWindow::parse(Some("7d")).unwrap().as_str(), "7d");
    assert_eq!(AnalyticsWindow::parse(Some("30d")).unwrap().as_str(), "30d");
    assert_eq!(AnalyticsWindow::parse(Some("90d")).unwrap().as_str(), "90d");
    assert_eq!(AnalyticsWindow::parse(None).unwrap().as_str(), "7d");
    assert!(AnalyticsWindow::parse(Some("365d")).is_err());

    assert_eq!(compute_webhook_success_rate(0, 0, 0), 100.0);
    assert_eq!(compute_webhook_success_rate(9, 1, 0), 90.0);
    assert_eq!(compute_webhook_success_rate(0, 4, 1), 0.0);
}

#[test]
fn test_metrics_label_cardinality_guards_and_documented_names() {
    for forbidden in FORBIDDEN_HIGH_CARDINALITY_LABELS {
        assert!(!is_safe_metric_label(forbidden));
        assert!(!is_safe_metric_label(&forbidden.to_uppercase()));
    }
    assert!(!is_safe_metric_label("   "));
    assert!(is_safe_metric_label("plane"));
    assert!(is_safe_metric_label("outcome"));
    assert!(!DOCUMENTED_METRIC_NAMES.is_empty());
}

macro_rules! classify_plane_test {
    ($name:ident, $path:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(classify_plane($path), $expected);
        }
    };
}

classify_plane_test!(test_plane_oidc_oauth2, "/oauth2/authorize", "oidc");
classify_plane_test!(test_plane_oidc_well_known, "/.well-known/jwks.json", "oidc");
classify_plane_test!(test_plane_client, "/v1/client/auth/sign-in", "client");
classify_plane_test!(test_plane_backend, "/v1/backend/users", "backend");
classify_plane_test!(test_plane_control, "/v1/control/apps", "control");
classify_plane_test!(test_plane_health, "/health/ready", "health");
classify_plane_test!(test_plane_metrics, "/metrics", "metrics");
classify_plane_test!(test_plane_legacy, "/auth/login", "legacy");

#[test]
fn test_redaction_and_traceparent_extraction() {
    let raw = "sk_live_secretvalue whsec_abc Authorization: Bearer eyJhbGciOiJFUzI1NiJ9.a.b";
    let redacted = redact_sensitive_text(raw);
    assert!(!redacted.contains("secretvalue"));
    assert!(!redacted.contains("whsec_abc"));
    assert!(!redacted.contains("eyJhbGciOiJFUzI1NiJ9"));

    let mut payload = json!({
        "password": "my-password",
        "email": "user@example.test",
        "nested": { "client_secret": "shhh" }
    });
    redact_sensitive_json(&mut payload);
    assert_eq!(payload["password"], "[REDACTED]");
    assert_eq!(payload["email"], "user@example.test");
    assert_eq!(payload["nested"]["client_secret"], "[REDACTED]");

    let tp = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    let ctx = extract_context_from_traceparent(tp);
    assert!(ctx.span().span_context().is_valid());
    let invalid_ctx = extract_context_from_traceparent("invalid-tp");
    assert!(!invalid_ctx.span().span_context().is_valid());
}

macro_rules! ssrf_v4_cidr_matrix_test {
    ($name:ident, $a:expr, $b:expr, $c:expr, $d:expr, $allow_loop:expr, $blocked:expr) => {
        #[test]
        fn $name() {
            assert_eq!(
                is_blocked_ip(IpAddr::V4(Ipv4Addr::new($a, $b, $c, $d)), $allow_loop),
                $blocked
            );
        }
    };
}

ssrf_v4_cidr_matrix_test!(
    test_ssrf_cidr_cgnat_upper_100_127,
    100,
    127,
    255,
    254,
    true,
    true
);
ssrf_v4_cidr_matrix_test!(
    test_ssrf_cidr_cgnat_outside_100_128,
    100,
    128,
    0,
    1,
    false,
    false
);
ssrf_v4_cidr_matrix_test!(
    test_ssrf_cidr_benchmark_198_19,
    198,
    19,
    255,
    1,
    false,
    true
);
ssrf_v4_cidr_matrix_test!(test_ssrf_cidr_broadcast_255, 255, 255, 255, 255, true, true);
ssrf_v4_cidr_matrix_test!(test_ssrf_cidr_multicast_224, 224, 0, 0, 1, true, true);
ssrf_v4_cidr_matrix_test!(test_ssrf_cidr_doc_192_0_2, 192, 0, 2, 1, false, true);
ssrf_v4_cidr_matrix_test!(test_ssrf_cidr_doc_203_0_113, 203, 0, 113, 1, false, true);
ssrf_v4_cidr_matrix_test!(test_ssrf_cidr_quad8_public, 8, 8, 8, 8, false, false);
ssrf_v4_cidr_matrix_test!(
    test_ssrf_cidr_127_0_0_2_dev_allowed,
    127,
    0,
    0,
    2,
    true,
    false
);
ssrf_v4_cidr_matrix_test!(
    test_ssrf_cidr_127_0_0_2_prod_blocked,
    127,
    0,
    0,
    2,
    false,
    true
);

macro_rules! ssrf_v6_extra_matrix_test {
    ($name:ident, $addr:expr, $allow_loop:expr, $blocked:expr) => {
        #[test]
        fn $name() {
            let v6: Ipv6Addr = $addr.parse().unwrap();
            assert_eq!(is_blocked_ip(IpAddr::V6(v6), $allow_loop), $blocked);
        }
    };
}

ssrf_v6_extra_matrix_test!(test_ssrf_v6_unspecified, "::", false, true);
ssrf_v6_extra_matrix_test!(test_ssrf_v6_multicast_ff02, "ff02::1", false, true);
ssrf_v6_extra_matrix_test!(test_ssrf_v6_sitelocal_fec0, "fec0::1", false, true);
ssrf_v6_extra_matrix_test!(
    test_ssrf_v6_v4mapped_10_0_0_1,
    "::ffff:10.0.0.1",
    true,
    true
);
ssrf_v6_extra_matrix_test!(
    test_ssrf_v6_v4mapped_192_168,
    "::ffff:192.168.1.1",
    true,
    true
);
ssrf_v6_extra_matrix_test!(
    test_ssrf_v6_v4mapped_loopback_prod,
    "::ffff:127.0.0.1",
    false,
    true
);
ssrf_v6_extra_matrix_test!(
    test_ssrf_v6_v4mapped_loopback_dev,
    "::ffff:127.0.0.1",
    true,
    false
);
ssrf_v6_extra_matrix_test!(
    test_ssrf_v6_google_dns_public,
    "2001:4860:4860::8888",
    false,
    false
);

macro_rules! webhook_retry_schedule_test {
    ($name:ident, $attempt:expr, $perm:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(compute_next_retry_delay_secs($attempt, $perm), $expected);
        }
    };
}

webhook_retry_schedule_test!(test_retry_transient_1, 1, false, Some(10));
webhook_retry_schedule_test!(test_retry_transient_2, 2, false, Some(30));
webhook_retry_schedule_test!(test_retry_transient_3, 3, false, Some(120));
webhook_retry_schedule_test!(test_retry_transient_4, 4, false, Some(600));
webhook_retry_schedule_test!(test_retry_transient_5, 5, false, Some(1800));
webhook_retry_schedule_test!(test_retry_transient_6, 6, false, Some(7200));
webhook_retry_schedule_test!(test_retry_transient_7, 7, false, Some(21600));
webhook_retry_schedule_test!(test_retry_transient_8, 8, false, Some(43200));
webhook_retry_schedule_test!(test_retry_transient_9_dlq, 9, false, None);
webhook_retry_schedule_test!(test_retry_perm_1, 1, true, Some(30));
webhook_retry_schedule_test!(test_retry_perm_2, 2, true, Some(120));
webhook_retry_schedule_test!(test_retry_perm_3, 3, true, Some(600));
webhook_retry_schedule_test!(test_retry_perm_4_dlq, 4, true, None);

macro_rules! perm_4xx_test {
    ($name:ident, $status:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(is_permanent_4xx($status), $expected);
        }
    };
}

perm_4xx_test!(test_perm_4xx_401, Some(401), true);
perm_4xx_test!(test_perm_4xx_403, Some(403), true);
perm_4xx_test!(test_perm_4xx_408_retryable, Some(408), false);
perm_4xx_test!(test_perm_4xx_422, Some(422), true);
perm_4xx_test!(test_perm_4xx_429_retryable, Some(429), false);
perm_4xx_test!(test_perm_4xx_502_retryable, Some(502), false);
perm_4xx_test!(test_perm_4xx_503_retryable, Some(503), false);

macro_rules! sso_amr_matrix_test {
    ($name:ident, $amr:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let mut input = sso_base_input();
            input.require_mfa = true;
            input.sso_amr = vec![$amr.to_string()];
            assert_eq!(evaluate_sso_policy(&input), $expected);
        }
    };
}

sso_amr_matrix_test!(
    test_sso_amr_totp_satisfies_mfa,
    "totp",
    SsoPolicyDecision::IssueCode
);
sso_amr_matrix_test!(
    test_sso_amr_otp_satisfies_mfa,
    "otp",
    SsoPolicyDecision::IssueCode
);
sso_amr_matrix_test!(
    test_sso_amr_webauthn_satisfies_mfa,
    "webauthn",
    SsoPolicyDecision::IssueCode
);
sso_amr_matrix_test!(
    test_sso_amr_pwd_alone_requires_login,
    "pwd",
    SsoPolicyDecision::RequireLogin
);

#[test]
fn test_sso_policy_prompt_login_and_none_returns_login_required() {
    let mut input = sso_base_input();
    input.prompt = Some("none login".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "login_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_prompt_consent_and_none_on_existing_member_errors() {
    let mut input = sso_base_input();
    input.prompt = Some("none consent".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "consent_required",
            ..
        }
    ));
}

#[test]
fn test_sso_policy_require_mfa_without_mfa_and_prompt_none_errors() {
    let mut input = sso_base_input();
    input.require_mfa = true;
    input.sso_amr = vec!["pwd".to_string()];
    input.prompt = Some("none".to_string());
    assert!(matches!(
        evaluate_sso_policy(&input),
        SsoPolicyDecision::ErrorRedirect {
            error: "interaction_required",
            ..
        }
    ));
}

#[test]
fn test_analytics_window_granularity_and_buckets() {
    assert_eq!(AnalyticsWindow::Hours24.granularity(), "hour");
    assert_eq!(AnalyticsWindow::Hours24.bucket_count(), 24);
    assert_eq!(AnalyticsWindow::Days7.granularity(), "day");
    assert_eq!(AnalyticsWindow::Days7.bucket_count(), 7);
    assert_eq!(AnalyticsWindow::Days30.bucket_count(), 30);
    assert_eq!(AnalyticsWindow::Days90.bucket_count(), 90);
}

#[test]
fn test_org_slug_80_char_boundary() {
    let max_ok = "a".repeat(80);
    let over = "a".repeat(81);
    assert_eq!(validate_org_slug(&max_ok).unwrap(), max_ok);
    assert!(validate_org_slug(&over).is_err());
}

#[test]
fn test_perm_slug_100_char_boundary() {
    let max_ok = format!("p:{}", "a".repeat(98));
    let over = format!("p:{}", "a".repeat(99));
    assert_eq!(validate_permission_slug(&max_ok).unwrap(), max_ok);
    assert!(validate_permission_slug(&over).is_err());
}

#[test]
fn test_redact_sensitive_json_nested_arrays_and_tokens() {
    let mut data = json!({
        "items": [
            { "access_token": "tok-1", "safe": "ok" },
            { "refresh_token": "tok-2", "nested": { "private_key": "pem" } }
        ]
    });
    redact_sensitive_json(&mut data);
    assert_eq!(data["items"][0]["access_token"], "[REDACTED]");
    assert_eq!(data["items"][0]["safe"], "ok");
    assert_eq!(data["items"][1]["refresh_token"], "[REDACTED]");
    assert_eq!(data["items"][1]["nested"]["private_key"], "[REDACTED]");
}

macro_rules! secret_scope_valid_test {
    ($name:ident, $scope:expr) => {
        #[test]
        fn $name() {
            let res = validate_secret_scopes(&[$scope.to_string()]).unwrap();
            assert_eq!(res, vec![$scope.to_string()]);
        }
    };
}

secret_scope_valid_test!(test_secret_scope_users_read, "users:read");
secret_scope_valid_test!(test_secret_scope_users_write, "users:write");
secret_scope_valid_test!(test_secret_scope_sessions_read, "sessions:read");
secret_scope_valid_test!(test_secret_scope_sessions_revoke, "sessions:revoke");
secret_scope_valid_test!(test_secret_scope_orgs_read, "orgs:read");
secret_scope_valid_test!(test_secret_scope_orgs_manage, "orgs:manage");
secret_scope_valid_test!(test_secret_scope_sync_read, "sync:read");
secret_scope_valid_test!(test_secret_scope_wildcard, "*");

macro_rules! scoped_perm_truth_table_test {
    ($name:ident, $app:expr, $org:expr, $active:expr, $target:expr, $req:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let app_vec: Vec<String> = $app.into_iter().map(str::to_string).collect();
            let org_vec: Vec<String> = $org.into_iter().map(str::to_string).collect();
            assert_eq!(
                evaluate_scoped_permission(&app_vec, &org_vec, $active, $target, $req),
                $expected
            );
        }
    };
}

scoped_perm_truth_table_test!(
    test_perm_app_wins_without_org,
    vec!["app:admin"],
    Vec::<&str>::new(),
    None,
    None,
    "app:admin",
    true
);
scoped_perm_truth_table_test!(
    test_perm_app_wins_even_with_org_mismatch,
    vec!["app:admin"],
    Vec::<&str>::new(),
    Some("o1"),
    Some("o2"),
    "app:admin",
    true
);
scoped_perm_truth_table_test!(
    test_perm_org_allowed_same_org,
    Vec::<&str>::new(),
    vec!["org:bill"],
    Some("o1"),
    Some("o1"),
    "org:bill",
    true
);
scoped_perm_truth_table_test!(
    test_perm_org_denied_different_org,
    Vec::<&str>::new(),
    vec!["org:bill"],
    Some("o1"),
    Some("o2"),
    "org:bill",
    false
);
scoped_perm_truth_table_test!(
    test_perm_org_denied_when_no_active_org,
    Vec::<&str>::new(),
    vec!["org:bill"],
    None,
    Some("o1"),
    "org:bill",
    false
);
scoped_perm_truth_table_test!(
    test_perm_org_allowed_when_active_set_target_none,
    Vec::<&str>::new(),
    vec!["org:bill"],
    Some("o1"),
    None,
    "org:bill",
    true
);
scoped_perm_truth_table_test!(
    test_perm_denied_when_unheld,
    vec!["app:read"],
    vec!["org:read"],
    Some("o1"),
    Some("o1"),
    "org:write",
    false
);

macro_rules! redact_pattern_test {
    ($name:ident, $token:expr) => {
        #[test]
        fn $name() {
            let line = format!("failure token={} done", $token);
            let sanitized = redact_sensitive_text(&line);
            assert!(!sanitized.contains($token));
            assert!(sanitized.contains("[REDACTED]"));
        }
    };
}

redact_pattern_test!(test_redact_sk_live, "sk_live_0123456789abcdef");
redact_pattern_test!(test_redact_sk_test, "sk_test_0123456789abcdef");
redact_pattern_test!(test_redact_whsec, "whsec_supersecret0001");
redact_pattern_test!(test_redact_orginv, "orginv_tokenvalue9999");
redact_pattern_test!(
    test_redact_jwt_eyj,
    "eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxIn0.sigval"
);

#[test]
fn test_webhook_hmac_empty_secret_list_rejects() {
    let now = 1_700_000_000i64;
    assert!(verify_signature_header("v1=abc", &[], now, b"{}", now, 300).is_err());
}

#[test]
fn test_webhook_hmac_future_skew_rejected() {
    let sec = generate_webhook_signing_secret();
    let now = 1_700_000_000i64;
    let body = b"{}";
    let sig = build_signature_header(&[&sec], now + 301, body);
    assert!(verify_signature_header(&sig, &[&sec], now + 301, body, now, 300).is_err());
}

#[test]
fn test_webhook_hmac_boundary_exact_300s_allowed() {
    let sec = generate_webhook_signing_secret();
    let now = 1_700_000_000i64;
    let body = b"{}";
    let sig = build_signature_header(&[&sec], now - 300, body);
    assert!(verify_signature_header(&sig, &[&sec], now - 300, body, now, 300).is_ok());
}
