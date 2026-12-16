use axum::http::StatusCode;
use jsonwebtoken::{encode, Algorithm, EncodingKey, Header};
use serde_json::{json, Value};
use std::str::FromStr;
use uuid::Uuid;

use auth_api::errors::AppError;
use auth_api::models::{
    AccessTokenClaims, AggregateType, AppSessionId, AppUserId, ApplicationId, AuditEvent,
    CredentialType, DeveloperId, DomainEventEnvelope, DomainEventType, EmailVerificationClaims,
    EnrollmentPolicy, EnvironmentId, EnvironmentKind, OrganizationId, Permission, Role,
    SsoSessionId, UserId, WorkspaceId, WorkspaceRole,
};
use auth_api::repositories::redis_ephemeral::normalize_email;
use auth_api::services::password_hasher::{
    argon2_max_concurrency, hash_password_async, verify_dummy_password_async, verify_password_async,
};
use auth_api::services::signing_keys::{
    decrypt_envelope, encrypt_envelope, generate_es256_keypair, JwksDocument,
    OAUTH_SECRET_AAD_PURPOSE, SIGNING_KEY_AAD_PURPOSE, WEBHOOK_SECRET_AAD_PURPOSE,
};
use auth_api::services::tokens::{
    generate_email_verification_token, generate_opaque_refresh_token, generate_token_pair,
    generate_token_pair_with_roles_and_permissions, hash_token, issue_es256_access_token_with_key,
    issue_es256_id_token_with_key, validate_access_token, validate_email_verification_token,
    validate_refresh_token, verify_es256_access_token_with_jwk, verify_es256_id_token_with_jwk,
    IdTokenClaims, IssueAccessTokenInput, ACCESS_TOKEN_TYP, ID_TOKEN_TYP,
};

macro_rules! id_roundtrip_test {
    ($name:ident, $ty:ty) => {
        #[test]
        fn $name() {
            let first = <$ty>::new();
            let second = <$ty>::new();
            assert_ne!(first, second);

            let raw = first.to_string();
            let parsed = <$ty>::from_str(&raw).expect("valid uuid string should parse");
            assert_eq!(parsed, first);
            assert_eq!(parsed.into_inner(), *first.as_uuid());

            let uuid_val = Uuid::new_v4();
            let wrapped = <$ty>::from_uuid(uuid_val);
            assert_eq!(Uuid::from(wrapped), uuid_val);

            let serialized = serde_json::to_string(&wrapped).expect("id should serialize");
            let deserialized: $ty =
                serde_json::from_str(&serialized).expect("id should deserialize");
            assert_eq!(deserialized, wrapped);

            assert!(<$ty>::from_str("not-a-valid-uuid").is_err());
        }
    };
}

id_roundtrip_test!(test_id_developer_roundtrip, DeveloperId);
id_roundtrip_test!(test_id_workspace_roundtrip, WorkspaceId);
id_roundtrip_test!(test_id_application_roundtrip, ApplicationId);
id_roundtrip_test!(test_id_environment_roundtrip, EnvironmentId);
id_roundtrip_test!(test_id_user_roundtrip, UserId);
id_roundtrip_test!(test_id_app_user_roundtrip, AppUserId);
id_roundtrip_test!(test_id_app_session_roundtrip, AppSessionId);
id_roundtrip_test!(test_id_organization_roundtrip, OrganizationId);
id_roundtrip_test!(test_id_sso_session_roundtrip, SsoSessionId);

macro_rules! role_matrix_test {
    ($name:ident, $input:expr, $expected:expr, $expected_str:expr) => {
        #[test]
        fn $name() {
            let parsed = Role::from_str($input).expect("infallible");
            assert_eq!(parsed, $expected);
            assert_eq!(parsed.as_str(), $expected_str);
            assert_eq!(parsed.to_string(), $expected_str);
            let encoded = serde_json::to_string(&parsed).unwrap();
            let decoded: Role = serde_json::from_str(&encoded).unwrap();
            assert_eq!(decoded, parsed);
        }
    };
}

role_matrix_test!(test_role_user_lower, "user", Role::User, "user");
role_matrix_test!(test_role_user_trimmed_upper, "  USER ", Role::User, "user");
role_matrix_test!(test_role_admin_lower, "admin", Role::Admin, "admin");
role_matrix_test!(test_role_admin_mixed, "AdMiN", Role::Admin, "admin");
role_matrix_test!(
    test_role_custom_moderator,
    "Moderator",
    Role::Custom("moderator".to_string()),
    "moderator"
);
role_matrix_test!(
    test_role_custom_billing,
    "billing_manager",
    Role::Custom("billing_manager".to_string()),
    "billing_manager"
);

macro_rules! permission_matrix_test {
    ($name:ident, $perm:expr, $expected_str:expr) => {
        #[test]
        fn $name() {
            assert_eq!($perm.as_str(), $expected_str);
            assert_eq!($perm.to_string(), $expected_str);
            let serialized = serde_json::to_value(&$perm).unwrap();
            assert_eq!(serialized, Value::String($expected_str.to_string()));
        }
    };
}

permission_matrix_test!(
    test_permission_profile_read,
    Permission::ProfileRead,
    "profile.read"
);
permission_matrix_test!(
    test_permission_profile_write,
    Permission::ProfileWrite,
    "profile.write"
);
permission_matrix_test!(
    test_permission_sessions_read,
    Permission::SessionsRead,
    "sessions.read"
);
permission_matrix_test!(
    test_permission_sessions_delete,
    Permission::SessionsDelete,
    "sessions.delete"
);
permission_matrix_test!(
    test_permission_users_read,
    Permission::UsersRead,
    "users.read"
);
permission_matrix_test!(
    test_permission_users_delete,
    Permission::UsersDelete,
    "users.delete"
);
permission_matrix_test!(
    test_permission_custom_audit,
    Permission::Custom("audit.export".to_string()),
    "audit.export"
);

macro_rules! enum_serde_test {
    ($name:ident, $val:expr, $wire:expr, $ty:ty) => {
        #[test]
        fn $name() {
            let encoded = serde_json::to_string(&$val).unwrap();
            assert_eq!(encoded, format!("\"{}\"", $wire));
            let decoded: $ty = serde_json::from_str(&encoded).unwrap();
            assert_eq!(decoded, $val);
        }
    };
}

enum_serde_test!(
    test_env_kind_development,
    EnvironmentKind::Development,
    "development",
    EnvironmentKind
);
enum_serde_test!(
    test_env_kind_production,
    EnvironmentKind::Production,
    "production",
    EnvironmentKind
);
enum_serde_test!(
    test_enrollment_consent_required,
    EnrollmentPolicy::ConsentRequired,
    "consent_required",
    EnrollmentPolicy
);
enum_serde_test!(
    test_enrollment_auto_join,
    EnrollmentPolicy::AutoJoin,
    "auto_join",
    EnrollmentPolicy
);
enum_serde_test!(
    test_enrollment_invite_only,
    EnrollmentPolicy::InviteOnly,
    "invite_only",
    EnrollmentPolicy
);
enum_serde_test!(
    test_workspace_role_owner,
    WorkspaceRole::Owner,
    "owner",
    WorkspaceRole
);
enum_serde_test!(
    test_workspace_role_admin,
    WorkspaceRole::Admin,
    "admin",
    WorkspaceRole
);
enum_serde_test!(
    test_workspace_role_developer,
    WorkspaceRole::Developer,
    "developer",
    WorkspaceRole
);
enum_serde_test!(
    test_workspace_role_viewer,
    WorkspaceRole::Viewer,
    "viewer",
    WorkspaceRole
);
enum_serde_test!(
    test_credential_publishable,
    CredentialType::Publishable,
    "publishable",
    CredentialType
);
enum_serde_test!(
    test_credential_secret,
    CredentialType::Secret,
    "secret",
    CredentialType
);

macro_rules! audit_event_roundtrip_test {
    ($name:ident, $variant:expr, $wire:expr) => {
        #[test]
        fn $name() {
            assert_eq!($variant.as_str(), $wire);
            let parsed = AuditEvent::from_str($wire).unwrap();
            assert_eq!(parsed, $variant);
            let json_val = serde_json::to_string(&$variant).unwrap();
            assert_eq!(json_val, format!("\"{}\"", $wire));
        }
    };
}

audit_event_roundtrip_test!(
    test_audit_event_login_success,
    AuditEvent::LoginSuccess,
    "LOGIN_SUCCESS"
);
audit_event_roundtrip_test!(
    test_audit_event_login_failed,
    AuditEvent::LoginFailed,
    "LOGIN_FAILED"
);
audit_event_roundtrip_test!(test_audit_event_logout, AuditEvent::Logout, "LOGOUT");
audit_event_roundtrip_test!(
    test_audit_event_password_changed,
    AuditEvent::PasswordChanged,
    "PASSWORD_CHANGED"
);
audit_event_roundtrip_test!(
    test_audit_event_email_verified,
    AuditEvent::EmailVerified,
    "EMAIL_VERIFIED"
);
audit_event_roundtrip_test!(
    test_audit_event_session_revoked,
    AuditEvent::SessionRevoked,
    "SESSION_REVOKED"
);
audit_event_roundtrip_test!(
    test_audit_event_mfa_enabled,
    AuditEvent::MfaEnabled,
    "MFA_ENABLED"
);
audit_event_roundtrip_test!(
    test_audit_event_mfa_failed,
    AuditEvent::MfaFailed,
    "MFA_FAILED"
);
audit_event_roundtrip_test!(
    test_audit_event_account_locked,
    AuditEvent::AccountLocked,
    "ACCOUNT_LOCKED"
);

#[test]
fn test_audit_event_unknown_fails() {
    assert!(AuditEvent::from_str("UNKNOWN_EVENT").is_err());
    assert!(AuditEvent::from_str("login_success").is_err());
}

macro_rules! domain_event_type_test {
    ($name:ident, $event_type:expr, $wire:expr, $agg_type:expr) => {
        #[test]
        fn $name() {
            let env = DomainEventEnvelope::new(
                $event_type,
                Some(Uuid::new_v4()),
                $agg_type,
                Uuid::new_v4(),
                3,
                json!({ "ok": true }),
            );
            let value = serde_json::to_value(&env).unwrap();
            assert_eq!(value["spec_version"], "1.0");
            assert_eq!(value["event_type"], $wire);
            assert_eq!(value["aggregate_version"], 3);
            let decoded: DomainEventEnvelope = serde_json::from_value(value).unwrap();
            assert_eq!(decoded.event_type, $event_type);
            assert_eq!(decoded.aggregate_type, $agg_type);
        }
    };
}

domain_event_type_test!(
    test_domain_event_user_created,
    DomainEventType::UserCreated,
    "user.created",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_user_updated,
    DomainEventType::UserUpdated,
    "user.updated",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_user_deleted,
    DomainEventType::UserDeleted,
    "user.deleted",
    AggregateType::User
);
domain_event_type_test!(
    test_domain_event_user_suspended,
    DomainEventType::UserSuspended,
    "user.suspended",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_user_email_verified,
    DomainEventType::UserEmailVerified,
    "user.email_verified",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_membership_created,
    DomainEventType::MembershipCreated,
    "membership.created",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_membership_updated,
    DomainEventType::MembershipUpdated,
    "membership.updated",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_membership_revoked,
    DomainEventType::MembershipRevoked,
    "membership.revoked",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_session_created,
    DomainEventType::SessionCreated,
    "session.created",
    AggregateType::AppSession
);
domain_event_type_test!(
    test_domain_event_session_revoked,
    DomainEventType::SessionRevoked,
    "session.revoked",
    AggregateType::AppSession
);
domain_event_type_test!(
    test_domain_event_role_assigned,
    DomainEventType::RoleAssigned,
    "role.assigned",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_role_revoked,
    DomainEventType::RoleRevoked,
    "role.revoked",
    AggregateType::ApplicationUser
);
domain_event_type_test!(
    test_domain_event_org_created,
    DomainEventType::OrganizationCreated,
    "organization.created",
    AggregateType::Organization
);
domain_event_type_test!(
    test_domain_event_org_updated,
    DomainEventType::OrganizationUpdated,
    "organization.updated",
    AggregateType::Organization
);
domain_event_type_test!(
    test_domain_event_org_deleted,
    DomainEventType::OrganizationDeleted,
    "organization.deleted",
    AggregateType::Organization
);
domain_event_type_test!(
    test_domain_event_org_member_added,
    DomainEventType::OrganizationMemberAdded,
    "organization.member_added",
    AggregateType::OrganizationMember
);
domain_event_type_test!(
    test_domain_event_org_member_updated,
    DomainEventType::OrganizationMemberUpdated,
    "organization.member_updated",
    AggregateType::OrganizationMember
);
domain_event_type_test!(
    test_domain_event_org_member_removed,
    DomainEventType::OrganizationMemberRemoved,
    "organization.member_removed",
    AggregateType::OrganizationMember
);
domain_event_type_test!(
    test_domain_event_webhook_test,
    DomainEventType::WebhookTest,
    "webhook.test",
    AggregateType::WebhookEndpoint
);

#[test]
fn test_domain_event_omits_none_environment_id() {
    let env = DomainEventEnvelope::new(
        DomainEventType::UserDeleted,
        None,
        AggregateType::User,
        Uuid::new_v4(),
        1,
        json!({}),
    );
    let obj = serde_json::to_value(&env).unwrap();
    assert!(obj.get("environment_id").is_none());
}

#[test]
fn test_access_token_claims_deserialize_without_sid_backward_compat() {
    let legacy_json = json!({
        "sub": "user-1",
        "email": "u@example.test",
        "display_name": "U",
        "roles": ["user"],
        "permissions": ["profile.read"],
        "iat": 1000,
        "exp": 2000,
        "jti": "jti-1"
    });
    let parsed: AccessTokenClaims = serde_json::from_value(legacy_json).unwrap();
    assert!(parsed.sid.is_none());
    let serialized = serde_json::to_value(&parsed).unwrap();
    assert!(serialized.get("sid").is_none());
}

#[test]
fn test_access_token_claims_serialize_with_sid() {
    let claims = AccessTokenClaims {
        sub: "u1".to_string(),
        email: "u@example.test".to_string(),
        display_name: "U".to_string(),
        sid: Some("sess-123".to_string()),
        roles: vec!["user".to_string()],
        permissions: vec!["profile.read".to_string()],
        iat: 10,
        exp: 20,
        jti: "j1".to_string(),
    };
    let serialized = serde_json::to_value(&claims).unwrap();
    assert_eq!(serialized["sid"], "sess-123");
}

#[test]
fn test_env_kind_from_db_str_valid_and_invalid() {
    assert_eq!(
        EnvironmentKind::from_db_str("development"),
        Some(EnvironmentKind::Development)
    );
    assert_eq!(
        EnvironmentKind::from_db_str("production"),
        Some(EnvironmentKind::Production)
    );
    assert_eq!(EnvironmentKind::from_db_str("staging"), None);
    assert_eq!(EnvironmentKind::from_db_str(""), None);
}

#[test]
fn test_envelope_encryption_roundtrip_signing_key() {
    let secret = b"pkcs8-secret-material-bytes-1234";
    let kek = "very-strong-master-kek-at-least-32-chars";
    let ct = encrypt_envelope(secret, kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    let pt = decrypt_envelope(&ct, kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    assert_eq!(pt.as_slice(), secret);
}

#[test]
fn test_envelope_encryption_roundtrip_oauth_secret() {
    let secret = b"oauth-client-secret-xyz";
    let kek = "another-master-kek-with-32-chars-minimum";
    let ct = encrypt_envelope(secret, kek, "v2", OAUTH_SECRET_AAD_PURPOSE).unwrap();
    let pt = decrypt_envelope(&ct, kek, "v2", OAUTH_SECRET_AAD_PURPOSE).unwrap();
    assert_eq!(pt.as_slice(), secret);
}

#[test]
fn test_envelope_encryption_roundtrip_webhook_secret() {
    let secret = b"whsec_abcdef123456";
    let kek = "webhook-kek-super-secret-32-characters";
    let ct = encrypt_envelope(secret, kek, "v1", WEBHOOK_SECRET_AAD_PURPOSE).unwrap();
    let pt = decrypt_envelope(&ct, kek, "v1", WEBHOOK_SECRET_AAD_PURPOSE).unwrap();
    assert_eq!(pt.as_slice(), secret);
}

#[test]
fn test_envelope_encryption_nonces_produce_distinct_ciphertexts() {
    let secret = b"identical-secret";
    let kek = "uniform-kek-secret-32-characters-long";
    let ct1 = encrypt_envelope(secret, kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    let ct2 = encrypt_envelope(secret, kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    assert_ne!(ct1, ct2);
}

#[test]
fn test_envelope_decrypt_rejects_wrong_purpose_aad() {
    let kek = "uniform-kek-secret-32-characters-long";
    let ct = encrypt_envelope(b"secret", kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    assert!(decrypt_envelope(&ct, kek, "v1", OAUTH_SECRET_AAD_PURPOSE).is_err());
    assert!(decrypt_envelope(&ct, kek, "v1", WEBHOOK_SECRET_AAD_PURPOSE).is_err());
    assert!(decrypt_envelope(&ct, kek, "v1", "user_totp_secret").is_err());
}

#[test]
fn test_envelope_decrypt_rejects_wrong_kek_version() {
    let kek = "uniform-kek-secret-32-characters-long";
    let ct = encrypt_envelope(b"secret", kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    assert!(decrypt_envelope(&ct, kek, "v2", SIGNING_KEY_AAD_PURPOSE).is_err());
}

#[test]
fn test_envelope_decrypt_rejects_wrong_kek_secret() {
    let ct = encrypt_envelope(b"secret", "kek-alpha", "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    assert!(decrypt_envelope(&ct, "kek-beta", "v1", SIGNING_KEY_AAD_PURPOSE).is_err());
}

#[test]
fn test_envelope_decrypt_rejects_corrupted_tag() {
    let kek = "uniform-kek-secret-32-characters-long";
    let mut ct = encrypt_envelope(b"secret-payload", kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    let last = ct.len() - 1;
    ct[last] ^= 0xFF;
    assert!(decrypt_envelope(&ct, kek, "v1", SIGNING_KEY_AAD_PURPOSE).is_err());
}

#[test]
fn test_envelope_decrypt_rejects_corrupted_nonce() {
    let kek = "uniform-kek-secret-32-characters-long";
    let mut ct = encrypt_envelope(b"secret-payload", kek, "v1", SIGNING_KEY_AAD_PURPOSE).unwrap();
    ct[0] ^= 0x01;
    assert!(decrypt_envelope(&ct, kek, "v1", SIGNING_KEY_AAD_PURPOSE).is_err());
}

#[test]
fn test_envelope_decrypt_rejects_truncated_payload() {
    assert!(decrypt_envelope(&[1, 2, 3], "kek", "v1", SIGNING_KEY_AAD_PURPOSE).is_err());
    assert!(decrypt_envelope(&[0u8; 28], "kek", "v1", SIGNING_KEY_AAD_PURPOSE).is_err());
}

#[test]
fn test_es256_keypair_properties_and_jwks_serialization() {
    let k1 = generate_es256_keypair().unwrap();
    let k2 = generate_es256_keypair().unwrap();
    assert_ne!(k1.kid, k2.kid);
    assert_eq!(k1.public_jwk.kty, "EC");
    assert_eq!(k1.public_jwk.crv, "P-256");
    assert_eq!(k1.public_jwk.key_use, "sig");
    assert_eq!(k1.public_jwk.alg, "ES256");
    assert!(!k1.public_jwk.x.is_empty());
    assert!(!k1.public_jwk.y.is_empty());

    let doc = JwksDocument {
        keys: vec![
            serde_json::to_value(&k1.public_jwk).unwrap(),
            serde_json::to_value(&k2.public_jwk).unwrap(),
        ],
    };
    assert_eq!(doc.keys.len(), 2);
}

#[test]
fn test_hash_token_sha256_hex_properties() {
    let h1 = hash_token("abc");
    let h2 = hash_token("abd");
    let h3 = hash_token("abc");
    assert_eq!(h1.len(), 64);
    assert!(h1.chars().all(|c| c.is_ascii_hexdigit()));
    assert_eq!(h1, h3);
    assert_ne!(h1, h2);
}

#[test]
fn test_opaque_refresh_token_format_and_uniqueness() {
    let t1 = generate_opaque_refresh_token();
    let t2 = generate_opaque_refresh_token();
    assert!(t1.starts_with("rt_"));
    assert_eq!(t1.len(), 3 + 64);
    assert_ne!(t1, t2);
}

#[test]
fn test_es256_access_token_issue_and_verify_roundtrip() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let user_id = UserId::new();
    let app_user_id = AppUserId::new();
    let session_id = AppSessionId::new();
    let org_id = OrganizationId::new();

    let (token, issued) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id,
            environment_id: env_id,
            authorized_party: "app-client-1",
            app_user_id,
            session_id,
            active_organization_id: Some(org_id),
            roles: vec!["admin".to_string()],
            permissions: vec!["billing:write".to_string()],
            amr: vec!["pwd".to_string(), "mfa".to_string()],
            acr: "aal2".to_string(),
            version: 7,
            ttl_secs: 900,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    let header = jsonwebtoken::decode_header(&token).unwrap();
    assert_eq!(header.alg, Algorithm::ES256);
    assert_eq!(header.kid.as_deref(), Some(key.kid.as_str()));
    assert_eq!(header.typ.as_deref(), Some(ACCESS_TOKEN_TYP));

    let verified = verify_es256_access_token_with_jwk(
        &token,
        &key.public_jwk,
        "https://auth.example.com",
        &env_id.to_string(),
    )
    .unwrap();
    assert_eq!(verified.sub, user_id.to_string());
    assert_eq!(verified.sid, session_id.to_string());
    assert_eq!(
        verified.org_id.as_deref(),
        Some(org_id.to_string().as_str())
    );
    assert_eq!(verified.amr, vec!["pwd", "mfa"]);
    assert_eq!(verified.acr, "aal2");
    assert_eq!(verified.ver, 7);
    assert_eq!(verified.jti, issued.jti);
}

#[test]
fn test_es256_access_token_rejects_wrong_jwk() {
    let k1 = generate_es256_keypair().unwrap();
    let k2 = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();

    let (token, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "app-client-1",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec![],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: 300,
        },
        &k1.kid,
        &k1.pkcs8_der,
    )
    .unwrap();

    assert!(verify_es256_access_token_with_jwk(
        &token,
        &k2.public_jwk,
        "https://auth.example.com",
        &env_id.to_string()
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_wrong_issuer() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let (token, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "azp",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec![],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: 300,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    assert!(verify_es256_access_token_with_jwk(
        &token,
        &key.public_jwk,
        "https://evil.example.com",
        &env_id.to_string()
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_wrong_audience() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let other_env = EnvironmentId::new();
    let (token, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "azp",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec![],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: 300,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    assert!(verify_es256_access_token_with_jwk(
        &token,
        &key.public_jwk,
        "https://auth.example.com",
        &other_env.to_string()
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_expired_token() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let (token, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "azp",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec![],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: -120,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    assert!(verify_es256_access_token_with_jwk(
        &token,
        &key.public_jwk,
        "https://auth.example.com",
        &env_id.to_string()
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_tampered_payload() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let (token, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "azp",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec!["member".to_string()],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: 300,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    let parts: Vec<&str> = token.split('.').collect();
    let tampered = format!("{}.{}x.{}", parts[0], parts[1], parts[2]);
    assert!(verify_es256_access_token_with_jwk(
        &tampered,
        &key.public_jwk,
        "https://auth.example.com",
        &env_id.to_string()
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_hs256_alg_downgrade() {
    let key = generate_es256_keypair().unwrap();
    let now = chrono::Utc::now().timestamp();
    let claims = json!({
        "iss": "https://auth.example.com",
        "sub": "u1",
        "aud": "env1",
        "azp": "client1",
        "app_user_id": "au1",
        "sid": "s1",
        "roles": [],
        "permissions": [],
        "amr": ["pwd"],
        "acr": "aal1",
        "ver": 1,
        "iat": now,
        "exp": now + 300,
        "jti": "j1"
    });
    let mut header = Header::new(Algorithm::HS256);
    header.typ = Some(ACCESS_TOKEN_TYP.to_string());
    let forged = encode(&header, &claims, &EncodingKey::from_secret(b"weak")).unwrap();
    assert!(verify_es256_access_token_with_jwk(
        &forged,
        &key.public_jwk,
        "https://auth.example.com",
        "env1"
    )
    .is_err());
}

#[test]
fn test_es256_access_token_rejects_id_token_type_confusion() {
    let key = generate_es256_keypair().unwrap();
    let now = chrono::Utc::now().timestamp();
    let id_claims = IdTokenClaims {
        iss: "https://auth.example.com".to_string(),
        sub: "u1".to_string(),
        aud: "client-1".to_string(),
        nonce: Some("n1".to_string()),
        auth_time: now,
        amr: vec!["pwd".to_string()],
        acr: "aal1".to_string(),
        email: "u@example.test".to_string(),
        email_verified: true,
        name: "User".to_string(),
        picture: None,
        app_user_id: "au1".to_string(),
        ver: 1,
        iat: now,
        exp: now + 300,
    };
    let id_jwt = issue_es256_id_token_with_key(&id_claims, &key.kid, &key.pkcs8_der).unwrap();

    assert!(verify_es256_access_token_with_jwk(
        &id_jwt,
        &key.public_jwk,
        "https://auth.example.com",
        "client-1"
    )
    .is_err());
}

#[test]
fn test_es256_id_token_issue_and_verify_roundtrip() {
    let key = generate_es256_keypair().unwrap();
    let now = chrono::Utc::now().timestamp();
    let id_claims = IdTokenClaims {
        iss: "https://auth.example.com".to_string(),
        sub: "u-99".to_string(),
        aud: "client-99".to_string(),
        nonce: Some("nonce-xyz".to_string()),
        auth_time: now,
        amr: vec!["pwd".to_string(), "mfa".to_string()],
        acr: "aal2".to_string(),
        email: "alice@example.test".to_string(),
        email_verified: true,
        name: "Alice".to_string(),
        picture: Some("https://cdn.example.test/p.png".to_string()),
        app_user_id: "au-99".to_string(),
        ver: 4,
        iat: now,
        exp: now + 600,
    };
    let id_jwt = issue_es256_id_token_with_key(&id_claims, &key.kid, &key.pkcs8_der).unwrap();
    let header = jsonwebtoken::decode_header(&id_jwt).unwrap();
    assert_eq!(header.typ.as_deref(), Some(ID_TOKEN_TYP));

    let verified = verify_es256_id_token_with_jwk(
        &id_jwt,
        &key.public_jwk,
        "https://auth.example.com",
        "client-99",
    )
    .unwrap();
    assert_eq!(verified, id_claims);
}

#[test]
fn test_es256_id_token_rejects_access_token_type_confusion() {
    let key = generate_es256_keypair().unwrap();
    let env_id = EnvironmentId::new();
    let (at_jwt, _) = issue_es256_access_token_with_key(
        IssueAccessTokenInput {
            issuer_url: "https://auth.example.com",
            user_id: UserId::new(),
            environment_id: env_id,
            authorized_party: "azp",
            app_user_id: AppUserId::new(),
            session_id: AppSessionId::new(),
            active_organization_id: None,
            roles: vec![],
            permissions: vec![],
            amr: vec!["pwd".to_string()],
            acr: "aal1".to_string(),
            version: 1,
            ttl_secs: 300,
        },
        &key.kid,
        &key.pkcs8_der,
    )
    .unwrap();

    assert!(verify_es256_id_token_with_jwk(
        &at_jwt,
        &key.public_jwk,
        "https://auth.example.com",
        &env_id.to_string()
    )
    .is_err());
}

#[test]
fn test_hs256_token_pair_default_roles_and_sid_preserved() {
    let user_id = Uuid::new_v4();
    let session_id = Uuid::new_v4();
    let secret = "jwt-test-secret-minimum-32-chars-ok";
    let pair = generate_token_pair(
        user_id,
        "alice@example.test",
        "Alice",
        session_id,
        secret,
        900,
        3600,
    )
    .unwrap();

    assert_eq!(pair.token_type, "Bearer");
    assert_eq!(pair.expires_in, 900);

    let access = validate_access_token(&pair.access_token, secret).unwrap();
    assert_eq!(access.sub, user_id.to_string());
    assert_eq!(access.sid.as_deref(), Some(session_id.to_string().as_str()));
    assert_eq!(access.roles, vec!["user"]);
    assert!(access.permissions.contains(&"profile.read".to_string()));

    let refresh = validate_refresh_token(&pair.refresh_token, secret).unwrap();
    assert_eq!(refresh.sub, user_id.to_string());
    assert_eq!(refresh.session_id, session_id.to_string());
}

#[test]
fn test_hs256_token_pair_custom_roles_and_permissions() {
    let user_id = Uuid::new_v4();
    let session_id = Uuid::new_v4();
    let secret = "jwt-test-secret-minimum-32-chars-ok";
    let pair = generate_token_pair_with_roles_and_permissions(
        user_id,
        "admin@example.test",
        "Admin",
        vec!["admin".to_string()],
        vec!["users.read".to_string(), "users.delete".to_string()],
        session_id,
        secret,
        600,
        7200,
    )
    .unwrap();

    let access = validate_access_token(&pair.access_token, secret).unwrap();
    assert_eq!(access.roles, vec!["admin"]);
    assert_eq!(access.permissions, vec!["users.read", "users.delete"]);
}

#[test]
fn test_hs256_access_token_wrong_secret_fails() {
    let pair = generate_token_pair(
        Uuid::new_v4(),
        "a@b.test",
        "A",
        Uuid::new_v4(),
        "secret-one-long-enough",
        900,
        3600,
    )
    .unwrap();
    assert!(validate_access_token(&pair.access_token, "secret-two-long-enough").is_err());
    assert!(validate_refresh_token(&pair.refresh_token, "secret-two-long-enough").is_err());
}

#[test]
fn test_email_verification_token_roundtrip_and_wrong_secret() {
    let uid = Uuid::new_v4();
    let token = generate_email_verification_token(uid, "verify@example.test", "email-sec-123", 600)
        .unwrap();
    let claims: EmailVerificationClaims =
        validate_email_verification_token(&token, "email-sec-123").unwrap();
    assert_eq!(claims.sub, uid.to_string());
    assert_eq!(claims.email, "verify@example.test");
    assert!(validate_email_verification_token(&token, "wrong-sec").is_err());
}

#[test]
fn test_hs256_rejects_none_algorithm_token() {
    let mut header = Header::new(Algorithm::HS256);
    header.alg = Algorithm::HS512;
    let fake = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxIn0.";
    assert!(validate_access_token(fake, "secret").is_err());
    assert!(validate_refresh_token(fake, "secret").is_err());
}

#[test]
fn test_argon2_concurrency_bounds() {
    let concurrency = argon2_max_concurrency();
    assert!((1..=32).contains(&concurrency));
}

#[tokio::test]
async fn test_password_hash_and_verify_valid_ascii() {
    let pw = "StrongP@ssword2026!".to_string();
    let hash = hash_password_async(pw.clone()).await.unwrap();
    assert!(hash.starts_with("$argon2id$"));
    assert!(verify_password_async(pw, hash.clone()).await.unwrap());
    assert!(!verify_password_async("WrongPassword!".to_string(), hash)
        .await
        .unwrap());
}

#[tokio::test]
async fn test_password_hash_and_verify_unicode() {
    let pw = "Sécüré🔑Pásswørd!".to_string();
    let hash = hash_password_async(pw.clone()).await.unwrap();
    assert!(verify_password_async(pw, hash).await.unwrap());
}

#[tokio::test]
async fn test_password_hash_accepts_exact_128_ascii_chars() {
    let pw = "a".repeat(128);
    let hash = hash_password_async(pw.clone()).await.unwrap();
    assert!(verify_password_async(pw, hash).await.unwrap());
}

#[tokio::test]
async fn test_password_hash_rejects_129_ascii_chars() {
    let pw = "a".repeat(129);
    let err = hash_password_async(pw).await.unwrap_err();
    assert!(matches!(err, AppError::Validation(_)));
}

#[tokio::test]
async fn test_password_hash_rejects_over_512_bytes_multibyte() {
    let pw = "😀".repeat(129);
    let err = hash_password_async(pw).await.unwrap_err();
    assert!(matches!(err, AppError::Validation(_)));
}

#[tokio::test]
async fn test_password_hash_accepts_128_4byte_chars_512_bytes_exact() {
    let pw = "😀".repeat(128);
    assert_eq!(pw.len(), 512);
    assert_eq!(pw.chars().count(), 128);
    let hash = hash_password_async(pw.clone()).await.unwrap();
    assert!(verify_password_async(pw, hash).await.unwrap());
}

#[tokio::test]
async fn test_password_verify_malformed_phc_returns_false_not_err() {
    assert!(
        !verify_password_async("pw123".to_string(), "not-a-phc-hash".to_string())
            .await
            .unwrap()
    );
}

#[tokio::test]
async fn test_dummy_password_verify_completes_cleanly() {
    verify_dummy_password_async("candidate-secret".to_string()).await;
}

macro_rules! email_norm_test {
    ($name:ident, $input:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(normalize_email($input), $expected);
        }
    };
}

email_norm_test!(
    test_normalize_email_lowercase,
    "Alice@Example.COM",
    "alice@example.com"
);
email_norm_test!(
    test_normalize_email_trim_spaces,
    "   bob@example.org  ",
    "bob@example.org"
);
email_norm_test!(
    test_normalize_email_mixed_trim,
    "\t\n  Admin.User+Tag@Signet.Dev \n",
    "admin.user+tag@signet.dev"
);
email_norm_test!(
    test_normalize_email_already_normalized,
    "clean@signet.dev",
    "clean@signet.dev"
);

macro_rules! app_error_envelope_test {
    ($name:ident, $err:expr, $status:expr, $code:expr, $req_id:expr) => {
        #[test]
        fn $name() {
            let (status, env) = $err.to_envelope($req_id);
            assert_eq!(status, $status);
            assert_eq!(env.status, $status.as_u16());
            assert_eq!(env.error.code, $code);
            assert_eq!(env.error.request_id, $req_id);
            assert!(!env.error.message.is_empty());
        }
    };
}

app_error_envelope_test!(
    test_err_user_not_found,
    AppError::UserNotFound,
    StatusCode::NOT_FOUND,
    "USER_NOT_FOUND",
    Some("req-1".to_string())
);
app_error_envelope_test!(
    test_err_invalid_credentials,
    AppError::InvalidCredentials,
    StatusCode::UNAUTHORIZED,
    "INVALID_CREDENTIALS",
    None
);
app_error_envelope_test!(
    test_err_second_factor_required,
    AppError::SecondFactorRequired,
    StatusCode::UNAUTHORIZED,
    "SECOND_FACTOR_REQUIRED",
    None
);
app_error_envelope_test!(
    test_err_invalid_second_factor,
    AppError::InvalidSecondFactor,
    StatusCode::UNAUTHORIZED,
    "INVALID_SECOND_FACTOR",
    None
);
app_error_envelope_test!(
    test_err_step_up_required,
    AppError::StepUpRequired,
    StatusCode::FORBIDDEN,
    "STEP_UP_REQUIRED",
    None
);
app_error_envelope_test!(
    test_err_email_exists,
    AppError::EmailAlreadyExists,
    StatusCode::CONFLICT,
    "EMAIL_ALREADY_EXISTS",
    None
);
app_error_envelope_test!(
    test_err_session_not_found,
    AppError::SessionNotFound,
    StatusCode::UNAUTHORIZED,
    "SESSION_NOT_FOUND",
    None
);
app_error_envelope_test!(
    test_err_invalid_token,
    AppError::InvalidToken("bad sig".to_string()),
    StatusCode::UNAUTHORIZED,
    "INVALID_TOKEN",
    None
);
app_error_envelope_test!(
    test_err_token_expired,
    AppError::TokenExpired,
    StatusCode::UNAUTHORIZED,
    "TOKEN_EXPIRED",
    None
);
app_error_envelope_test!(
    test_err_unauthorized,
    AppError::Unauthorized("missing".to_string()),
    StatusCode::UNAUTHORIZED,
    "UNAUTHORIZED",
    None
);
app_error_envelope_test!(
    test_err_forbidden,
    AppError::Forbidden("denied".to_string()),
    StatusCode::FORBIDDEN,
    "FORBIDDEN",
    None
);
app_error_envelope_test!(
    test_err_not_found,
    AppError::NotFound("item".to_string()),
    StatusCode::NOT_FOUND,
    "NOT_FOUND",
    None
);
app_error_envelope_test!(
    test_err_too_many_requests,
    AppError::TooManyRequests("slow down".to_string()),
    StatusCode::TOO_MANY_REQUESTS,
    "TOO_MANY_REQUESTS",
    Some("req-429".to_string())
);
app_error_envelope_test!(
    test_err_validation,
    AppError::Validation("bad field".to_string()),
    StatusCode::UNPROCESSABLE_ENTITY,
    "VALIDATION_ERROR",
    None
);
app_error_envelope_test!(
    test_err_oidc,
    AppError::OidcError("upstream 502".to_string()),
    StatusCode::BAD_GATEWAY,
    "OIDC_ERROR",
    None
);

#[test]
fn test_app_error_internal_variants_redact_sensitive_causes() {
    let (_, db_env) =
        AppError::Database(sqlx::Error::RowNotFound).to_envelope(Some("r-db".to_string()));
    assert_eq!(db_env.status, 500);
    assert_eq!(db_env.error.code, "DATABASE_ERROR");
    assert_eq!(db_env.error.message, "A database error occurred");

    let (_, redis_env) =
        AppError::Redis("secret redis password leak".to_string()).to_envelope(None);
    assert_eq!(redis_env.error.code, "CACHE_ERROR");
    assert!(!redis_env.error.message.contains("password"));

    let (_, tok_env) =
        AppError::TokenCreation("private pkcs8 detail".to_string()).to_envelope(None);
    assert_eq!(tok_env.error.code, "TOKEN_GENERATION_FAILED");
    assert!(!tok_env.error.message.contains("pkcs8"));

    let (_, pw_env) = AppError::PasswordHash("argon mem leak".to_string()).to_envelope(None);
    assert_eq!(pw_env.error.code, "AUTHENTICATION_ERROR");
    assert!(!pw_env.error.message.contains("argon"));

    let (_, int_env) = AppError::Internal("stack dump xyz".to_string()).to_envelope(None);
    assert_eq!(int_env.error.code, "INTERNAL_ERROR");
    assert!(!int_env.error.message.contains("xyz"));
}

use auth_api::middleware::AuthenticatedUser;
use auth_api::repositories::redis_keys::{
    env_app_session_key, env_cors_origins_key, env_credential_cache_key, env_key,
    env_login_attempt_key, env_pending_registration_key, env_rate_limit_key,
    env_token_blacklist_key, global_key, global_legacy_session_key, global_login_attempt_key,
    global_password_reset_key, global_pending_registration_key, global_rate_limit_key,
    global_social_oauth_state_key, global_sso_session_key, global_token_blacklist_key,
    global_verify_code_key,
};
use auth_api::services::authorization::{ensure_user_matches, ensure_user_or_admin};
use auth_api::services::social_oauth::generate_pkce_s256_pair;
use auth_api::services::tokens::TenantAccessTokenClaims;
use std::collections::HashSet;

fn make_auth_user(roles: &[Role], permissions: &[Permission]) -> AuthenticatedUser {
    AuthenticatedUser {
        user_id: Uuid::new_v4(),
        email: "user@signet.test".to_string(),
        display_name: "Tester".to_string(),
        session_id: Some(Uuid::new_v4()),
        jti: Uuid::new_v4().to_string(),
        roles: roles.iter().cloned().collect::<HashSet<_>>(),
        permissions: permissions.iter().cloned().collect::<HashSet<_>>(),
    }
}

#[test]
fn test_authenticated_user_has_role_positive_and_negative() {
    let u = make_auth_user(&[Role::User], &[]);
    assert!(u.has_role(&Role::User));
    assert!(!u.has_role(&Role::Admin));
    assert!(!u.has_role(&Role::Custom("billing".to_string())));
}

#[test]
fn test_authenticated_user_has_permission_and_any_all() {
    let u = make_auth_user(
        &[Role::User],
        &[Permission::ProfileRead, Permission::SessionsRead],
    );
    assert!(u.has_permission(&Permission::ProfileRead));
    assert!(!u.has_permission(&Permission::UsersDelete));
    assert!(u.has_any_permission(&[Permission::UsersDelete, Permission::SessionsRead]));
    assert!(!u.has_any_permission(&[Permission::UsersRead, Permission::UsersDelete]));
    assert!(u.has_all_permissions(&[Permission::ProfileRead, Permission::SessionsRead]));
    assert!(!u.has_all_permissions(&[Permission::ProfileRead, Permission::ProfileWrite]));
}

#[test]
fn test_ensure_user_matches_allows_self_and_denies_other() {
    let uid = Uuid::new_v4();
    let other = Uuid::new_v4();
    assert!(ensure_user_matches(uid, uid).is_ok());
    let err = ensure_user_matches(uid, other).unwrap_err();
    assert!(matches!(err, AppError::Forbidden(_)));
}

#[test]
fn test_ensure_user_or_admin_matrix() {
    let target = Uuid::new_v4();
    let regular = make_auth_user(&[Role::User], &[]);
    assert!(ensure_user_or_admin(&regular, regular.user_id).is_ok());
    assert!(matches!(
        ensure_user_or_admin(&regular, target),
        Err(AppError::Forbidden(_))
    ));

    let admin = make_auth_user(&[Role::Admin], &[]);
    assert!(ensure_user_or_admin(&admin, target).is_ok());
}

#[test]
fn test_social_oauth_pkce_s256_pair_valid_and_unique() {
    let (v1, c1) = generate_pkce_s256_pair();
    let (v2, c2) = generate_pkce_s256_pair();
    assert_ne!(v1, v2);
    assert_ne!(c1, c2);
    assert_eq!(v1.len(), 43);
    assert_eq!(c1.len(), 43);
    assert!(auth_api::services::oidc_provider::verify_pkce_s256(
        &v1, &c1
    ));
    assert!(!auth_api::services::oidc_provider::verify_pkce_s256(
        &v2, &c1
    ));
}

#[test]
fn test_tenant_access_token_claims_optional_org_fields_roundtrip() {
    let claims = TenantAccessTokenClaims {
        iss: "https://auth.example".to_string(),
        sub: "u1".to_string(),
        aud: "env1".to_string(),
        azp: "pk1".to_string(),
        app_user_id: "au1".to_string(),
        sid: "s1".to_string(),
        org_id: None,
        org_slug: None,
        org_role: None,
        org_permissions: vec![],
        scope: None,
        roles: vec!["user".to_string()],
        permissions: vec![],
        amr: vec!["pwd".to_string()],
        acr: "aal1".to_string(),
        ver: 1,
        iat: 100,
        exp: 200,
        jti: "j1".to_string(),
    };
    let val = serde_json::to_value(&claims).unwrap();
    assert!(val.get("org_id").is_none());
    assert!(val.get("org_permissions").is_none());
    let back: TenantAccessTokenClaims = serde_json::from_value(val).unwrap();
    assert_eq!(back, claims);
}

macro_rules! redis_global_key_test {
    ($name:ident, $key:expr, $prefix:expr) => {
        #[test]
        fn $name() {
            let k = $key;
            assert!(k.starts_with("idp:global:"));
            assert!(k.contains($prefix));
        }
    };
}

redis_global_key_test!(
    test_redis_key_global_custom,
    global_key("custom", "x"),
    "custom:x"
);
redis_global_key_test!(
    test_redis_key_global_sso_session,
    global_sso_session_key(SsoSessionId::new()),
    "sso_session:"
);
redis_global_key_test!(
    test_redis_key_global_legacy_session,
    global_legacy_session_key(Uuid::new_v4()),
    "session:"
);
redis_global_key_test!(
    test_redis_key_global_blacklist,
    global_token_blacklist_key("jti-123"),
    "blacklist:jti-123"
);
redis_global_key_test!(
    test_redis_key_global_login_attempt,
    global_login_attempt_key("a@b.test"),
    "login_attempt:a@b.test"
);
redis_global_key_test!(
    test_redis_key_global_verify_code,
    global_verify_code_key("123456"),
    "verify_code:123456"
);
redis_global_key_test!(
    test_redis_key_global_password_reset,
    global_password_reset_key("tok"),
    "password_reset:tok"
);
redis_global_key_test!(
    test_redis_key_global_rate_limit,
    global_rate_limit_key("ip"),
    "rate_limit:ip"
);
redis_global_key_test!(
    test_redis_key_global_pending_reg,
    global_pending_registration_key("a@b.test"),
    "pending_reg:a@b.test"
);
redis_global_key_test!(
    test_redis_key_global_social_oauth_state,
    global_social_oauth_state_key("hash"),
    "social_oauth_state:hash"
);

#[test]
fn test_redis_env_keys_isolate_distinct_environments() {
    let e1 = EnvironmentId::new();
    let e2 = EnvironmentId::new();
    let s1 = AppSessionId::new();

    assert_ne!(env_key(e1, "ns", "id"), env_key(e2, "ns", "id"));
    assert_ne!(env_app_session_key(e1, s1), env_app_session_key(e2, s1));
    assert_ne!(
        env_token_blacklist_key(e1, "j"),
        env_token_blacklist_key(e2, "j")
    );
    assert_ne!(
        env_login_attempt_key(e1, "u@test"),
        env_login_attempt_key(e2, "u@test")
    );
    assert_ne!(
        env_pending_registration_key(e1, "u@test"),
        env_pending_registration_key(e2, "u@test")
    );
    assert_ne!(env_rate_limit_key(e1, "ip"), env_rate_limit_key(e2, "ip"));
    assert_ne!(
        env_credential_cache_key(e1, "dig"),
        env_credential_cache_key(e2, "dig")
    );
    assert_ne!(env_cors_origins_key(e1), env_cors_origins_key(e2));
    assert!(env_cors_origins_key(e1).starts_with(&format!("env:{e1}:")));
}

macro_rules! pkce_unicode_email_norm_test {
    ($name:ident, $raw:expr, $expected:expr) => {
        #[test]
        fn $name() {
            assert_eq!(normalize_email($raw), $expected);
        }
    };
}

pkce_unicode_email_norm_test!(
    test_email_norm_leading_spaces,
    "   user@test.io",
    "user@test.io"
);
pkce_unicode_email_norm_test!(
    test_email_norm_trailing_tabs,
    "user@test.io\t\t",
    "user@test.io"
);
pkce_unicode_email_norm_test!(
    test_email_norm_upper_domain,
    "user@EXAMPLE.ORG",
    "user@example.org"
);
pkce_unicode_email_norm_test!(
    test_email_norm_upper_local,
    "USER.NAME@example.org",
    "user.name@example.org"
);
pkce_unicode_email_norm_test!(
    test_email_norm_plus_addressing,
    " Dev+CI@Signet.Dev ",
    "dev+ci@signet.dev"
);

use auth_api::config::AppConfig;
use std::collections::HashMap;

fn base_config_map() -> HashMap<String, String> {
    let mut map = HashMap::new();
    map.insert(
        "DATABASE_URL".to_string(),
        "postgres://auth:pass@localhost:5432/authdb".to_string(),
    );
    map.insert(
        "JWT_SECRET".to_string(),
        "super-strong-jwt-secret-at-least-32-chars".to_string(),
    );
    map.insert(
        "SIGNING_KEY_KEK".to_string(),
        "super-strong-kek-secret-at-least-32-chars".to_string(),
    );
    map
}

macro_rules! config_validation_matrix_test {
    ($name:ident, $key:expr, $val:expr, $ok:expr) => {
        #[test]
        fn $name() {
            let mut m = base_config_map();
            m.insert($key.to_string(), $val.to_string());
            assert_eq!(AppConfig::from_map(&m).is_ok(), $ok);
        }
    };
}

config_validation_matrix_test!(test_config_valid_defaults, "APP_ENV", "development", true);
config_validation_matrix_test!(
    test_config_postgresql_scheme_allowed,
    "DATABASE_URL",
    "postgresql://u:p@localhost/db",
    true
);
config_validation_matrix_test!(
    test_config_mysql_scheme_rejected,
    "DATABASE_URL",
    "mysql://u:p@localhost/db",
    false
);
config_validation_matrix_test!(
    test_config_short_jwt_secret_rejected,
    "JWT_SECRET",
    "too-short",
    false
);
config_validation_matrix_test!(
    test_config_short_kek_rejected,
    "SIGNING_KEY_KEK",
    "too-short-kek",
    false
);
config_validation_matrix_test!(
    test_config_invalid_trusted_proxy_cidr_rejected,
    "TRUSTED_PROXY_CIDRS",
    "bad-cidr",
    false
);
config_validation_matrix_test!(
    test_config_valid_trusted_proxy_cidrs,
    "TRUSTED_PROXY_CIDRS",
    "10.0.0.0/8, 172.16.0.0/12",
    true
);
config_validation_matrix_test!(
    test_config_invalid_issuer_url_rejected,
    "ISSUER_URL",
    "not a url",
    false
);
config_validation_matrix_test!(
    test_config_issuer_with_credentials_rejected,
    "ISSUER_URL",
    "https://user:pass@auth.example.com",
    false
);
config_validation_matrix_test!(
    test_config_prod_rejects_http_issuer,
    "APP_ENV",
    "production",
    false
);

#[test]
fn test_config_prod_succeeds_with_https_and_secure_cookie() {
    let mut m = base_config_map();
    m.insert("APP_ENV".to_string(), "production".to_string());
    m.insert("COOKIE_SECURE".to_string(), "true".to_string());
    m.insert(
        "ISSUER_URL".to_string(),
        "https://auth.signet.dev/".to_string(),
    );
    let cfg = AppConfig::from_map(&m).unwrap();
    assert!(cfg.cookie_secure);
    assert_eq!(cfg.issuer_url, "https://auth.signet.dev");
}

#[test]
fn test_config_prod_rejects_cookie_secure_false() {
    let mut m = base_config_map();
    m.insert("APP_ENV".to_string(), "production".to_string());
    m.insert("COOKIE_SECURE".to_string(), "false".to_string());
    m.insert(
        "ISSUER_URL".to_string(),
        "https://auth.signet.dev".to_string(),
    );
    assert!(AppConfig::from_map(&m).is_err());
}

#[test]
fn test_config_debug_redacts_secrets() {
    let cfg = AppConfig::from_map(&base_config_map()).unwrap();
    let dbg_str = format!("{cfg:?}");
    assert!(!dbg_str.contains("super-strong-jwt-secret"));
    assert!(!dbg_str.contains("super-strong-kek-secret"));
}

#[test]
fn test_config_missing_database_url_fails() {
    let mut m = base_config_map();
    m.remove("DATABASE_URL");
    assert!(AppConfig::from_map(&m).is_err());
}

#[test]
fn test_config_missing_jwt_secret_fails() {
    let mut m = base_config_map();
    m.remove("JWT_SECRET");
    assert!(AppConfig::from_map(&m).is_err());
}

#[test]
fn test_config_missing_kek_fails() {
    let mut m = base_config_map();
    m.remove("SIGNING_KEY_KEK");
    assert!(AppConfig::from_map(&m).is_err());
}

#[test]
fn test_config_cookie_domain_trims_empty_to_none() {
    let mut m = base_config_map();
    m.insert("COOKIE_DOMAIN".to_string(), "   ".to_string());
    assert_eq!(AppConfig::from_map(&m).unwrap().cookie_domain, None);

    m.insert("COOKIE_DOMAIN".to_string(), ".signet.dev".to_string());
    assert_eq!(
        AppConfig::from_map(&m).unwrap().cookie_domain.as_deref(),
        Some(".signet.dev")
    );
}

#[test]
fn test_config_expiry_and_pool_overrides() {
    let mut m = base_config_map();
    m.insert("AUTH_API_HOST".to_string(), "127.0.0.1".to_string());
    m.insert("AUTH_API_PORT".to_string(), "9090".to_string());
    m.insert("DATABASE_MAX_CONNECTIONS".to_string(), "32".to_string());
    m.insert("JWT_ACCESS_EXPIRY_SECS".to_string(), "600".to_string());
    m.insert("JWT_REFRESH_EXPIRY_SECS".to_string(), "172800".to_string());
    m.insert("LOGIN_MAX_ATTEMPTS".to_string(), "8".to_string());
    let cfg = AppConfig::from_map(&m).unwrap();
    assert_eq!(cfg.host, "127.0.0.1");
    assert_eq!(cfg.port, 9090);
    assert_eq!(cfg.db_max_connections, 32);
    assert_eq!(cfg.jwt_access_expiry_secs, 600);
    assert_eq!(cfg.jwt_refresh_expiry_secs, 172800);
    assert_eq!(cfg.login_max_attempts, 8);
}

macro_rules! id_ordering_hash_test {
    ($name:ident, $ty:ty) => {
        #[test]
        fn $name() {
            let mut set = std::collections::BTreeSet::new();
            let a = <$ty>::new();
            let b = <$ty>::new();
            set.insert(a);
            set.insert(b);
            set.insert(a);
            assert_eq!(set.len(), 2);
        }
    };
}

id_ordering_hash_test!(test_btreeset_developer_id, DeveloperId);
id_ordering_hash_test!(test_btreeset_workspace_id, WorkspaceId);
id_ordering_hash_test!(test_btreeset_application_id, ApplicationId);
id_ordering_hash_test!(test_btreeset_environment_id, EnvironmentId);
id_ordering_hash_test!(test_btreeset_user_id, UserId);
id_ordering_hash_test!(test_btreeset_app_user_id, AppUserId);
id_ordering_hash_test!(test_btreeset_app_session_id, AppSessionId);
id_ordering_hash_test!(test_btreeset_organization_id, OrganizationId);
id_ordering_hash_test!(test_btreeset_sso_session_id, SsoSessionId);
