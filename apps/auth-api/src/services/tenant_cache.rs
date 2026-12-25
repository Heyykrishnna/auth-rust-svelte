use chrono::{DateTime, Utc};
use deadpool_redis::Pool as RedisPool;
use serde::{de::DeserializeOwned, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use crate::config::AppConfig;
use crate::errors::AppError;
use crate::models::{ApplicationEnvironment, EnvironmentId};
use crate::repositories::redis_keys;
use crate::repositories::tenants::{
    self as tenant_repo, PublishableLookupRow, SecretAuthLookupRow,
};
use crate::services::tokens::hash_token;

const L1_TTL_SECS: u64 = 15;
const L2_TTL_SECS: u64 = 120;
const L1_MAX_ENTRIES: usize = 10_000;
const MISS_LOCK_SHARDS: usize = 64;

#[derive(Clone)]
struct CachedPublishableEntry {
    environment: ApplicationEnvironment,
    expires_at: Option<DateTime<Utc>>,
    cached_until: Instant,
}

#[derive(Clone)]
struct CachedSecretEntry {
    lookup: SecretAuthLookupRow,
    cached_until: Instant,
}

#[derive(Clone)]
struct CachedEnvEntry {
    environment: ApplicationEnvironment,
    cached_until: Instant,
}

fn publishable_l1() -> &'static Mutex<HashMap<(String, String), CachedPublishableEntry>> {
    static CACHE: OnceLock<Mutex<HashMap<(String, String), CachedPublishableEntry>>> =
        OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn secret_l1() -> &'static Mutex<HashMap<(String, String), CachedSecretEntry>> {
    static CACHE: OnceLock<Mutex<HashMap<(String, String), CachedSecretEntry>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn env_by_id_l1() -> &'static Mutex<HashMap<(String, EnvironmentId), CachedEnvEntry>> {
    static CACHE: OnceLock<Mutex<HashMap<(String, EnvironmentId), CachedEnvEntry>>> =
        OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn miss_locks() -> &'static Vec<tokio::sync::Mutex<()>> {
    static LOCKS: OnceLock<Vec<tokio::sync::Mutex<()>>> = OnceLock::new();
    LOCKS.get_or_init(|| {
        (0..MISS_LOCK_SHARDS)
            .map(|_| tokio::sync::Mutex::new(()))
            .collect()
    })
}

fn miss_lock_for(key: &str) -> &'static tokio::sync::Mutex<()> {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    key.hash(&mut hasher);
    let idx = (hasher.finish() as usize) % MISS_LOCK_SHARDS;
    &miss_locks()[idx]
}

fn db_scope(config: &AppConfig) -> String {
    let mut hasher = Sha256::new();
    hasher.update(config.database_url.as_bytes());
    hex::encode(hasher.finalize())
}

fn is_not_expired(expires_at: Option<DateTime<Utc>>, now_utc: DateTime<Utc>) -> bool {
    expires_at.is_none_or(|exp| exp > now_utc)
}

fn bounded_ttl_secs(default_secs: u64, expires_at: Option<DateTime<Utc>>) -> Option<u64> {
    let Some(exp) = expires_at else {
        return Some(default_secs);
    };
    let remaining = exp.signed_duration_since(Utc::now()).num_seconds();
    if remaining <= 0 {
        None
    } else {
        Some(default_secs.min(remaining as u64))
    }
}

fn bounded_l1_deadline(expires_at: Option<DateTime<Utc>>) -> Option<Instant> {
    let secs = bounded_ttl_secs(L1_TTL_SECS, expires_at)?;
    Some(Instant::now() + Duration::from_secs(secs))
}

fn insert_bounded<K, V>(
    map: &mut HashMap<K, V>,
    key: K,
    value: V,
    is_fresh: impl Fn(&V, Instant) -> bool,
) where
    K: Eq + Hash,
{
    let now = Instant::now();
    if map.len() >= L1_MAX_ENTRIES {
        map.retain(|_, v| is_fresh(v, now));
        if map.len() >= L1_MAX_ENTRIES {
            map.clear();
        }
    }
    map.insert(key, value);
}

fn cache_env_in_l1(scope: &str, env: &ApplicationEnvironment) {
    if let Ok(mut map) = env_by_id_l1().lock() {
        insert_bounded(
            &mut map,
            (scope.to_string(), env.id),
            CachedEnvEntry {
                environment: env.clone(),
                cached_until: Instant::now() + Duration::from_secs(L1_TTL_SECS),
            },
            |entry, now| entry.cached_until > now,
        );
    }
}

async fn read_l2_json<T: DeserializeOwned>(redis: &RedisPool, key: &str) -> Option<T> {
    let mut conn = redis.get().await.ok()?;
    let raw: Option<String> = redis::cmd("GET")
        .arg(key)
        .query_async(&mut conn)
        .await
        .ok()?;
    raw.and_then(|s| serde_json::from_str::<T>(&s).ok())
}

async fn write_l2_json<T: Serialize>(redis: &RedisPool, key: &str, value: &T, ttl_secs: u64) {
    if ttl_secs == 0 {
        return;
    }
    if let Ok(serialized) = serde_json::to_string(value) {
        if let Ok(mut conn) = redis.get().await {
            let _: Result<(), _> = redis::cmd("SETEX")
                .arg(key)
                .arg(ttl_secs)
                .arg(&serialized)
                .query_async(&mut conn)
                .await;
        }
    }
}

fn pk_redis_key(digest: &str) -> String {
    redis_keys::global_key("cred_lookup", &format!("pk:{digest}"))
}

fn sk_redis_key(digest: &str) -> String {
    redis_keys::global_key("cred_lookup", &format!("sk:{digest}"))
}

fn env_redis_key(env_id: EnvironmentId) -> String {
    redis_keys::env_key(env_id, "env_record", "active")
}

fn read_publishable_l1(scope: &str, digest: &str) -> Option<ApplicationEnvironment> {
    let now = Instant::now();
    let now_utc = Utc::now();
    let map = publishable_l1().lock().ok()?;
    let entry = map.get(&(scope.to_string(), digest.to_string()))?;
    if entry.cached_until > now && is_not_expired(entry.expires_at, now_utc) {
        Some(entry.environment.clone())
    } else {
        None
    }
}

fn store_publishable_l1(scope: &str, digest: &str, row: &PublishableLookupRow) {
    let Some(deadline) = bounded_l1_deadline(row.expires_at) else {
        return;
    };
    if let Ok(mut map) = publishable_l1().lock() {
        insert_bounded(
            &mut map,
            (scope.to_string(), digest.to_string()),
            CachedPublishableEntry {
                environment: row.environment.clone(),
                expires_at: row.expires_at,
                cached_until: deadline,
            },
            |entry, now| entry.cached_until > now,
        );
    }
    cache_env_in_l1(scope, &row.environment);
}

pub async fn resolve_publishable_environment(
    db: &PgPool,
    redis: &RedisPool,
    config: &AppConfig,
    publishable_key: &str,
) -> Result<Option<ApplicationEnvironment>, AppError> {
    let scope = db_scope(config);
    let digest = hash_token(publishable_key);

    if let Some(env) = read_publishable_l1(&scope, &digest) {
        return Ok(Some(env));
    }

    let _guard = miss_lock_for(&digest).lock().await;
    if let Some(env) = read_publishable_l1(&scope, &digest) {
        return Ok(Some(env));
    }

    let rkey = pk_redis_key(&digest);
    if let Some(row) = read_l2_json::<PublishableLookupRow>(redis, &rkey).await {
        if is_not_expired(row.expires_at, Utc::now()) {
            store_publishable_l1(&scope, &digest, &row);
            return Ok(Some(row.environment));
        }
    }

    let Some(row) = tenant_repo::find_active_publishable_lookup(db, publishable_key).await? else {
        return Ok(None);
    };

    store_publishable_l1(&scope, &digest, &row);
    if let Some(l2_ttl) = bounded_ttl_secs(L2_TTL_SECS, row.expires_at) {
        write_l2_json(redis, &rkey, &row, l2_ttl).await;
        write_l2_json(
            redis,
            &env_redis_key(row.environment.id),
            &row.environment,
            l2_ttl,
        )
        .await;
    }

    Ok(Some(row.environment))
}

fn read_secret_l1(scope: &str, digest: &str) -> Option<SecretAuthLookupRow> {
    let now = Instant::now();
    let now_utc = Utc::now();
    let map = secret_l1().lock().ok()?;
    let entry = map.get(&(scope.to_string(), digest.to_string()))?;
    if entry.cached_until > now && is_not_expired(entry.lookup.expires_at, now_utc) {
        Some(entry.lookup.clone())
    } else {
        None
    }
}

fn store_secret_l1(scope: &str, digest: &str, row: &SecretAuthLookupRow) {
    let Some(deadline) = bounded_l1_deadline(row.expires_at) else {
        return;
    };
    if let Ok(mut map) = secret_l1().lock() {
        insert_bounded(
            &mut map,
            (scope.to_string(), digest.to_string()),
            CachedSecretEntry {
                lookup: row.clone(),
                cached_until: deadline,
            },
            |entry, now| entry.cached_until > now,
        );
    }
    cache_env_in_l1(scope, &row.environment);
}

pub async fn resolve_secret_auth_lookup(
    db: &PgPool,
    redis: &RedisPool,
    config: &AppConfig,
    secret_digest: &str,
) -> Result<Option<SecretAuthLookupRow>, AppError> {
    let scope = db_scope(config);

    if let Some(row) = read_secret_l1(&scope, secret_digest) {
        return Ok(Some(row));
    }

    let _guard = miss_lock_for(secret_digest).lock().await;
    if let Some(row) = read_secret_l1(&scope, secret_digest) {
        return Ok(Some(row));
    }

    let rkey = sk_redis_key(secret_digest);
    if let Some(row) = read_l2_json::<SecretAuthLookupRow>(redis, &rkey).await {
        if is_not_expired(row.expires_at, Utc::now()) {
            store_secret_l1(&scope, secret_digest, &row);
            return Ok(Some(row));
        }
    }

    let Some(row) = tenant_repo::find_secret_auth_lookup(db, secret_digest).await? else {
        return Ok(None);
    };

    store_secret_l1(&scope, secret_digest, &row);
    if let Some(l2_ttl) = bounded_ttl_secs(L2_TTL_SECS, row.expires_at) {
        write_l2_json(redis, &rkey, &row, l2_ttl).await;
    }

    Ok(Some(row))
}

fn read_env_l1(scope: &str, env_id: EnvironmentId) -> Option<ApplicationEnvironment> {
    let now = Instant::now();
    let map = env_by_id_l1().lock().ok()?;
    let entry = map.get(&(scope.to_string(), env_id))?;
    if entry.cached_until > now {
        Some(entry.environment.clone())
    } else {
        None
    }
}

pub async fn resolve_environment_by_id(
    db: &PgPool,
    redis: &RedisPool,
    config: &AppConfig,
    env_id: EnvironmentId,
) -> Result<Option<ApplicationEnvironment>, AppError> {
    let scope = db_scope(config);

    if let Some(env) = read_env_l1(&scope, env_id) {
        return Ok(Some(env));
    }

    let lock_key = env_id.to_string();
    let _guard = miss_lock_for(&lock_key).lock().await;
    if let Some(env) = read_env_l1(&scope, env_id) {
        return Ok(Some(env));
    }

    let rkey = env_redis_key(env_id);
    if let Some(env) = read_l2_json::<ApplicationEnvironment>(redis, &rkey).await {
        cache_env_in_l1(&scope, &env);
        return Ok(Some(env));
    }

    let Some(env) = tenant_repo::find_environment_by_id(db, env_id).await? else {
        return Ok(None);
    };

    cache_env_in_l1(&scope, &env);
    write_l2_json(redis, &rkey, &env, L2_TTL_SECS).await;

    Ok(Some(env))
}

pub async fn invalidate_credential(redis: &RedisPool, env_id: EnvironmentId, raw_or_digest: &str) {
    let digest = if raw_or_digest.starts_with("pk_test_") || raw_or_digest.starts_with("pk_live_") {
        hash_token(raw_or_digest)
    } else {
        raw_or_digest.to_string()
    };

    if let Ok(mut map) = publishable_l1().lock() {
        map.retain(|(_, key_digest), entry| {
            key_digest != &digest && entry.environment.id != env_id
        });
    }
    if let Ok(mut map) = secret_l1().lock() {
        map.retain(|(_, key_digest), entry| {
            key_digest != &digest && entry.lookup.environment.id != env_id
        });
    }
    if let Ok(mut map) = env_by_id_l1().lock() {
        map.retain(|(_, cached_env_id), _| *cached_env_id != env_id);
    }

    if let Ok(mut conn) = redis.get().await {
        let env_cred_key = redis_keys::env_credential_cache_key(env_id, raw_or_digest);
        let pk_key = pk_redis_key(&digest);
        let sk_key = sk_redis_key(&digest);
        let env_key = env_redis_key(env_id);
        let _: Result<(), _> = redis::cmd("DEL")
            .arg(&[env_cred_key, pk_key, sk_key, env_key])
            .query_async(&mut conn)
            .await;
    }
}

pub async fn invalidate_environment(db: &PgPool, redis: &RedisPool, env_id: EnvironmentId) {
    if let Ok(mut map) = publishable_l1().lock() {
        map.retain(|_, entry| entry.environment.id != env_id);
    }
    if let Ok(mut map) = secret_l1().lock() {
        map.retain(|_, entry| entry.lookup.environment.id != env_id);
    }
    if let Ok(mut map) = env_by_id_l1().lock() {
        map.retain(|(_, cached_env_id), _| *cached_env_id != env_id);
    }

    let mut keys_to_delete = vec![env_redis_key(env_id)];
    if let Ok(creds) = tenant_repo::list_environment_credentials(db, env_id).await {
        for cred in creds {
            if let Some(hash) = cred.secret_hash {
                keys_to_delete.push(sk_redis_key(&hash));
                keys_to_delete.push(redis_keys::env_credential_cache_key(env_id, &hash));
            }
            if let Some(pk) = cred.public_key {
                let digest = hash_token(&pk);
                keys_to_delete.push(pk_redis_key(&digest));
                keys_to_delete.push(redis_keys::env_credential_cache_key(env_id, &pk));
            }
        }
    }

    if let Ok(mut conn) = redis.get().await {
        let _: Result<(), _> = redis::cmd("DEL")
            .arg(&keys_to_delete)
            .query_async(&mut conn)
            .await;
    }
}

pub fn clear_all_l1_caches() {
    if let Ok(mut map) = publishable_l1().lock() {
        map.clear();
    }
    if let Ok(mut map) = secret_l1().lock() {
        map.clear();
    }
    if let Ok(mut map) = env_by_id_l1().lock() {
        map.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::ApplicationId;
    use chrono::Duration as ChronoDuration;

    fn sample_env(id: EnvironmentId) -> ApplicationEnvironment {
        let now = Utc::now();
        ApplicationEnvironment {
            id,
            application_id: ApplicationId::new(),
            kind: "development".to_string(),
            slug: "dev".to_string(),
            enrollment_policy: "consent_required".to_string(),
            session_ttl_secs: 604800,
            access_token_ttl_secs: 300,
            require_email_verification: true,
            require_mfa: false,
            branding: serde_json::json!({}),
            settings: serde_json::json!({}),
            status: "active".to_string(),
            created_at: now,
            updated_at: now,
        }
    }

    #[test]
    fn expiry_clamps_cache_ttl() {
        let past = Utc::now() - ChronoDuration::seconds(5);
        assert!(!is_not_expired(Some(past), Utc::now()));
        assert_eq!(bounded_ttl_secs(120, Some(past)), None);

        let soon = Utc::now() + ChronoDuration::seconds(10);
        assert!(is_not_expired(Some(soon), Utc::now()));
        let ttl = bounded_ttl_secs(120, Some(soon)).unwrap();
        assert!((1..=10).contains(&ttl));

        assert_eq!(bounded_ttl_secs(120, None), Some(120));
    }

    #[test]
    fn publishable_and_secret_l1_eviction_and_invalidation() {
        clear_all_l1_caches();
        let env_id = EnvironmentId::new();
        let env = sample_env(env_id);
        let scope = "test-scope";
        let pk_digest = hash_token("pk_test_123");
        let row = PublishableLookupRow {
            environment: env.clone(),
            expires_at: None,
        };
        store_publishable_l1(scope, &pk_digest, &row);
        assert!(read_publishable_l1(scope, &pk_digest).is_some());
        assert!(read_env_l1(scope, env_id).is_some());

        let sk_digest = hash_token("sk_test_456");
        let sk_row = SecretAuthLookupRow {
            environment: env,
            credential_id: uuid::Uuid::new_v4(),
            stored_secret_hash: sk_digest.clone(),
            scopes: vec!["users:read".to_string()],
            expires_at: None,
        };
        store_secret_l1(scope, &sk_digest, &sk_row);
        assert!(read_secret_l1(scope, &sk_digest).is_some());

        clear_all_l1_caches();
        assert!(read_publishable_l1(scope, &pk_digest).is_none());
        assert!(read_secret_l1(scope, &sk_digest).is_none());
        assert!(read_env_l1(scope, env_id).is_none());
    }

    #[test]
    fn expired_entries_are_rejected_on_read() {
        clear_all_l1_caches();
        let env_id = EnvironmentId::new();
        let env = sample_env(env_id);
        let scope = "test-scope-exp";
        let pk_digest = hash_token("pk_test_exp");
        if let Ok(mut map) = publishable_l1().lock() {
            map.insert(
                (scope.to_string(), pk_digest.clone()),
                CachedPublishableEntry {
                    environment: env,
                    expires_at: Some(Utc::now() - ChronoDuration::seconds(1)),
                    cached_until: Instant::now() + Duration::from_secs(60),
                },
            );
        }
        assert!(read_publishable_l1(scope, &pk_digest).is_none());
    }
}
