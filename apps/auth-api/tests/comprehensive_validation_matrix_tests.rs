use auth_api::middleware::tracing::classify_plane;
use auth_api::models::EnvironmentKind;
use auth_api::services::account_security::{
    base32_decode, base32_encode, compute_totp_code, hash_backup_code,
};
use auth_api::services::credentials::key_matches_environment_kind;
use auth_api::services::metrics::{is_safe_metric_label, DOCUMENTED_METRIC_NAMES};
use auth_api::services::oidc_provider::verify_pkce_s256;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use sha2::{Digest, Sha256};

macro_rules! rfc6238_vector_test {
    ($name:ident, $ts:expr, $expected:expr) => {
        #[test]
        fn $name() {
            let secret = b"12345678901234567890";
            assert_eq!(compute_totp_code(secret, $ts), $expected);
        }
    };
}

rfc6238_vector_test!(test_rfc6238_vector_ts_59, 59, "287082");
rfc6238_vector_test!(test_rfc6238_vector_ts_1111111109, 1111111109, "081804");
rfc6238_vector_test!(test_rfc6238_vector_ts_1111111111, 1111111111, "050471");
rfc6238_vector_test!(test_rfc6238_vector_ts_1234567890, 1234567890, "005924");
rfc6238_vector_test!(test_rfc6238_vector_ts_2000000000, 2000000000, "279037");
rfc6238_vector_test!(test_rfc6238_vector_ts_20000000000, 20000000000, "353130");

macro_rules! base32_len_roundtrip_test {
    ($name:ident, $len:expr) => {
        #[test]
        fn $name() {
            let input: Vec<u8> = (0..$len).map(|i| ((i * 73 + 19) & 0xff) as u8).collect();
            let enc = base32_encode(&input);
            let dec = base32_decode(&enc).expect("valid base32");
            assert_eq!(dec, input);
        }
    };
}

base32_len_roundtrip_test!(test_base32_len_0, 0);
base32_len_roundtrip_test!(test_base32_len_1, 1);
base32_len_roundtrip_test!(test_base32_len_2, 2);
base32_len_roundtrip_test!(test_base32_len_3, 3);
base32_len_roundtrip_test!(test_base32_len_4, 4);
base32_len_roundtrip_test!(test_base32_len_5, 5);
base32_len_roundtrip_test!(test_base32_len_7, 7);
base32_len_roundtrip_test!(test_base32_len_10, 10);
base32_len_roundtrip_test!(test_base32_len_15, 15);
base32_len_roundtrip_test!(test_base32_len_19, 19);
base32_len_roundtrip_test!(test_base32_len_20, 20);
base32_len_roundtrip_test!(test_base32_len_32, 32);

macro_rules! pkce_charset_test {
    ($name:ident, $verifier:expr, $valid:expr) => {
        #[test]
        fn $name() {
            let mut h = Sha256::new();
            h.update($verifier.as_bytes());
            let ch = URL_SAFE_NO_PAD.encode(h.finalize());
            assert_eq!(verify_pkce_s256($verifier, &ch), $valid);
        }
    };
}

pkce_charset_test!(
    test_pkce_43_alpha,
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ",
    true
);
pkce_charset_test!(
    test_pkce_43_unreserved_symbols,
    "abc-def.ghi_jkl~mno0123456789ABCDEFGHIJKLMN",
    true
);
pkce_charset_test!(
    test_pkce_42_too_short,
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOP",
    false
);
pkce_charset_test!(
    test_pkce_rejects_plus,
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO+Q",
    false
);
pkce_charset_test!(
    test_pkce_rejects_slash,
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO/Q",
    false
);
pkce_charset_test!(
    test_pkce_rejects_equals,
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNO=Q",
    false
);
pkce_charset_test!(
    test_pkce_rejects_space_middle,
    "abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQ",
    false
);

macro_rules! metric_label_safety_test {
    ($name:ident, $label:expr, $safe:expr) => {
        #[test]
        fn $name() {
            assert_eq!(is_safe_metric_label($label), $safe);
        }
    };
}

metric_label_safety_test!(test_label_user_id_forbidden, "user_id", false);
metric_label_safety_test!(test_label_email_forbidden, "email", false);
metric_label_safety_test!(test_label_environment_id_forbidden, "environment_id", false);
metric_label_safety_test!(test_label_sub_forbidden, "sub", false);
metric_label_safety_test!(test_label_ip_forbidden, "ip", false);
metric_label_safety_test!(test_label_ip_address_forbidden, "ip_address", false);
metric_label_safety_test!(test_label_token_forbidden, "token", false);
metric_label_safety_test!(test_label_secret_forbidden, "secret", false);
metric_label_safety_test!(test_label_password_forbidden, "password", false);
metric_label_safety_test!(test_label_method_safe, "method", true);
metric_label_safety_test!(test_label_outcome_safe, "outcome", true);
metric_label_safety_test!(test_label_reason_safe, "reason", true);
metric_label_safety_test!(test_label_plane_safe, "plane", true);
metric_label_safety_test!(test_label_operation_safe, "operation", true);

#[test]
fn test_documented_metrics_list_contains_no_empty_entries() {
    assert!(DOCUMENTED_METRIC_NAMES.iter().all(|m| !m.trim().is_empty()));
}

macro_rules! key_env_kind_test {
    ($name:ident, $key:expr, $kind:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(key_matches_environment_kind($key, $kind), $expected);
        }
    };
}

key_env_kind_test!(
    test_key_pk_test_matches_dev,
    "pk_test_abc",
    EnvironmentKind::Development,
    true
);
key_env_kind_test!(
    test_key_sk_test_matches_dev,
    "sk_test_abc",
    EnvironmentKind::Development,
    true
);
key_env_kind_test!(
    test_key_pk_live_rejects_dev,
    "pk_live_abc",
    EnvironmentKind::Development,
    false
);
key_env_kind_test!(
    test_key_sk_live_rejects_dev,
    "sk_live_abc",
    EnvironmentKind::Development,
    false
);
key_env_kind_test!(
    test_key_pk_live_matches_prod,
    "pk_live_abc",
    EnvironmentKind::Production,
    true
);
key_env_kind_test!(
    test_key_sk_live_matches_prod,
    "sk_live_abc",
    EnvironmentKind::Production,
    true
);
key_env_kind_test!(
    test_key_pk_test_rejects_prod,
    "pk_test_abc",
    EnvironmentKind::Production,
    false
);
key_env_kind_test!(
    test_key_sk_test_rejects_prod,
    "sk_test_abc",
    EnvironmentKind::Production,
    false
);
key_env_kind_test!(
    test_key_unknown_prefix_rejects_both,
    "Bearer abc",
    EnvironmentKind::Production,
    false
);

macro_rules! plane_nested_route_test {
    ($name:ident, $path:expr, $plane:expr) => {
        #[test]
        fn $name() {
            assert_eq!(classify_plane($path), $plane);
        }
    };
}

plane_nested_route_test!(test_plane_nested_oauth_token, "/oauth2/token", "oidc");
plane_nested_route_test!(
    test_plane_nested_oauth_portal,
    "/oauth2/portal/account",
    "oidc"
);
plane_nested_route_test!(
    test_plane_nested_well_known_config,
    "/.well-known/openid-configuration",
    "oidc"
);
plane_nested_route_test!(
    test_plane_nested_client_orgs,
    "/v1/client/organizations",
    "client"
);
plane_nested_route_test!(
    test_plane_nested_backend_sync,
    "/v1/backend/sync/users",
    "backend"
);
plane_nested_route_test!(
    test_plane_nested_control_apps,
    "/v1/control/applications",
    "control"
);
plane_nested_route_test!(test_plane_nested_health_base, "/health", "health");
plane_nested_route_test!(test_plane_nested_metrics_base, "/metrics", "metrics");
plane_nested_route_test!(
    test_plane_nested_legacy_users,
    "/users/security/summary",
    "legacy"
);

macro_rules! backup_hash_normalization_test {
    ($name:ident, $a:expr, $b:expr, $equal:expr) => {
        #[test]
        fn $name() {
            assert_eq!(hash_backup_code($a) == hash_backup_code($b), $equal);
        }
    };
}

backup_hash_normalization_test!(
    test_backup_hash_case_insensitive,
    "ABCD-EFGH",
    "abcd-efgh",
    true
);
backup_hash_normalization_test!(
    test_backup_hash_dash_stripped,
    "ABCD-EFGH",
    "ABCDEFGH",
    true
);
backup_hash_normalization_test!(test_backup_hash_trimmed, "  ABCD-EFGH  ", "abcd-efgh", true);
backup_hash_normalization_test!(
    test_backup_hash_distinct_codes,
    "ABCD-EFGH",
    "ABCD-EFGJ",
    false
);

use auth_api::errors::AppError;
use auth_api::models::{AggregateType, CredentialType, EnrollmentPolicy, WorkspaceRole};
use axum::http::StatusCode;

macro_rules! from_db_str_test {
    ($name:ident, $raw:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(EnvironmentKind::from_db_str($raw), $expected);
        }
    };
}

from_db_str_test!(
    test_env_db_str_dev,
    "development",
    Some(EnvironmentKind::Development)
);
from_db_str_test!(
    test_env_db_str_prod,
    "production",
    Some(EnvironmentKind::Production)
);
from_db_str_test!(test_env_db_str_upper_dev_none, "DEVELOPMENT", None);
from_db_str_test!(test_env_db_str_staging_none, "staging", None);
from_db_str_test!(test_env_db_str_empty_none, "", None);

macro_rules! as_str_enum_test {
    ($name:ident, $val:expr, $wire:expr) => {
        #[test]
        fn $name() {
            assert_eq!($val.as_str(), $wire);
        }
    };
}

as_str_enum_test!(
    test_enroll_str_consent,
    EnrollmentPolicy::ConsentRequired,
    "consent_required"
);
as_str_enum_test!(
    test_enroll_str_auto,
    EnrollmentPolicy::AutoJoin,
    "auto_join"
);
as_str_enum_test!(
    test_enroll_str_invite,
    EnrollmentPolicy::InviteOnly,
    "invite_only"
);
as_str_enum_test!(test_ws_role_str_owner, WorkspaceRole::Owner, "owner");
as_str_enum_test!(test_ws_role_str_admin, WorkspaceRole::Admin, "admin");
as_str_enum_test!(test_ws_role_str_dev, WorkspaceRole::Developer, "developer");
as_str_enum_test!(test_ws_role_str_viewer, WorkspaceRole::Viewer, "viewer");
as_str_enum_test!(test_cred_str_pk, CredentialType::Publishable, "publishable");
as_str_enum_test!(test_cred_str_sk, CredentialType::Secret, "secret");

#[test]
fn test_aggregate_type_serde_roundtrip() {
    for agg in [
        AggregateType::User,
        AggregateType::ApplicationUser,
        AggregateType::AppSession,
        AggregateType::Organization,
        AggregateType::OrganizationMember,
        AggregateType::WebhookEndpoint,
    ] {
        let json = serde_json::to_string(&agg).unwrap();
        let back: AggregateType = serde_json::from_str(&json).unwrap();
        assert_eq!(back, agg);
    }
}

macro_rules! internal_err_status_test {
    ($name:ident, $err:expr, $code:expr) => {
        #[test]
        fn $name() {
            let (status, env) = $err.to_envelope(None);
            assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
            assert_eq!(env.error.code, $code);
        }
    };
}

internal_err_status_test!(
    test_status_500_token_creation,
    AppError::TokenCreation("e".to_string()),
    "TOKEN_GENERATION_FAILED"
);
internal_err_status_test!(
    test_status_500_password_hash,
    AppError::PasswordHash("e".to_string()),
    "AUTHENTICATION_ERROR"
);
internal_err_status_test!(
    test_status_500_database,
    AppError::Database(sqlx::Error::RowNotFound),
    "DATABASE_ERROR"
);
internal_err_status_test!(
    test_status_500_redis,
    AppError::Redis("e".to_string()),
    "CACHE_ERROR"
);
internal_err_status_test!(
    test_status_500_internal,
    AppError::Internal("e".to_string()),
    "INTERNAL_ERROR"
);
