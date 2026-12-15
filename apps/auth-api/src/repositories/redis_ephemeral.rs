use deadpool_redis::Pool as RedisPool;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::errors::AppError;
use crate::repositories::redis_keys;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PendingRegistration {
    pub email: String,
    pub display_name: String,
    pub password_hash: String,
    pub code: String,
    pub attempts: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VerificationCodeData {
    pub user_id: Uuid,
    pub email: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PendingSocialOAuthState {
    pub provider: String,
    pub code_verifier: String,
    pub nonce: String,
    pub redirect_uri: String,
}

const CONSUME_GET_DEL_SCRIPT: &str = r#"
local val = redis.call('GET', KEYS[1])
if val then
    redis.call('DEL', KEYS[1])
end
return val
"#;

pub fn normalize_email(email: &str) -> String {
    email.trim().to_lowercase()
}

pub async fn check_login_attempts(
    pool: &RedisPool,
    email: &str,
    max_attempts: u32,
) -> Result<Option<u32>, AppError> {
    let key = redis_keys::global_login_attempt_key(&normalize_email(email));
    check_attempts(pool, &key, max_attempts).await
}

pub(crate) async fn check_attempts(
    pool: &RedisPool,
    key: &str,
    max_attempts: u32,
) -> Result<Option<u32>, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let val: Option<String> = redis::cmd("GET")
        .arg(key)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    if let Some(s) = val {
        if let Ok(attempts) = s.parse::<u32>() {
            if attempts >= max_attempts {
                return Err(AppError::TooManyRequests(format!(
                    "Account temporarily locked due to too many failed login attempts ({} attempts). Please try again in 15 minutes.",
                    attempts
                )));
            }
            return Ok(Some(attempts));
        }
    }

    Ok(None)
}

pub async fn record_failed_login(
    pool: &RedisPool,
    email: &str,
    lockout_secs: u64,
) -> Result<u32, AppError> {
    let key = redis_keys::global_login_attempt_key(&normalize_email(email));
    record_failed_attempt(pool, &key, lockout_secs).await
}

pub(crate) async fn record_failed_attempt(
    pool: &RedisPool,
    key: &str,
    lockout_secs: u64,
) -> Result<u32, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let count: u32 = redis::Script::new(
        "local count = redis.call('INCR', KEYS[1])
         if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
         return count",
    )
    .key(key)
    .arg(lockout_secs)
    .invoke_async(&mut conn)
    .await
    .map_err(|e| AppError::Redis(e.to_string()))?;
    Ok(count)
}

pub async fn clear_login_attempts(pool: &RedisPool, email: &str) -> Result<(), AppError> {
    let key = redis_keys::global_login_attempt_key(&normalize_email(email));
    clear_attempts(pool, &key).await
}

pub(crate) async fn clear_attempts(pool: &RedisPool, key: &str) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let _: () = redis::cmd("DEL")
        .arg(key)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    Ok(())
}

pub async fn store_verification_code(
    pool: &RedisPool,
    code: &str,
    data: &VerificationCodeData,
    ttl_secs: u64,
) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_verify_code_key(code.trim());
    let value = serde_json::to_string(data).map_err(|e| AppError::Internal(e.to_string()))?;

    let _: () = redis::cmd("SETEX")
        .arg(&key)
        .arg(ttl_secs)
        .arg(&value)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    Ok(())
}

pub async fn consume_verification_code(
    pool: &RedisPool,
    code: &str,
) -> Result<Option<VerificationCodeData>, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_verify_code_key(code.trim());
    let val: Option<String> = redis::Script::new(CONSUME_GET_DEL_SCRIPT)
        .key(&key)
        .invoke_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    match val {
        Some(json_str) => {
            let data = serde_json::from_str::<VerificationCodeData>(&json_str)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            Ok(Some(data))
        }
        None => Ok(None),
    }
}

pub async fn store_password_reset_token(
    pool: &RedisPool,
    token: &str,
    user_id: Uuid,
    ttl_secs: u64,
) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_password_reset_key(token.trim());
    let value = user_id.to_string();

    let _: () = redis::cmd("SETEX")
        .arg(&key)
        .arg(ttl_secs)
        .arg(&value)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    Ok(())
}

pub async fn consume_password_reset_token(
    pool: &RedisPool,
    token: &str,
) -> Result<Option<Uuid>, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_password_reset_key(token.trim());
    let val: Option<String> = redis::Script::new(CONSUME_GET_DEL_SCRIPT)
        .key(&key)
        .invoke_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    match val {
        Some(user_id_str) => {
            let user_id = Uuid::parse_str(&user_id_str).map_err(|_| {
                AppError::InvalidToken("Malformed user ID in reset token".to_string())
            })?;
            Ok(Some(user_id))
        }
        None => Ok(None),
    }
}

pub async fn check_and_increment_rate_limit(
    pool: &RedisPool,
    identifier: &str,
    max_requests: u32,
    window_secs: u64,
) -> Result<bool, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_rate_limit_key(identifier);
    let count: i64 = redis::cmd("INCR")
        .arg(&key)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    if count == 1 {
        let _: () = redis::cmd("EXPIRE")
            .arg(&key)
            .arg(window_secs)
            .query_async(&mut conn)
            .await
            .map_err(|e| AppError::Redis(e.to_string()))?;
    }

    Ok(count <= max_requests as i64)
}

pub async fn store_pending_registration(
    pool: &RedisPool,
    registration: &PendingRegistration,
    ttl_secs: u64,
) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_pending_registration_key(&normalize_email(&registration.email));
    let value =
        serde_json::to_string(registration).map_err(|e| AppError::Internal(e.to_string()))?;

    let _: () = redis::cmd("SETEX")
        .arg(&key)
        .arg(ttl_secs)
        .arg(&value)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    Ok(())
}

pub async fn get_pending_registration(
    pool: &RedisPool,
    email: &str,
) -> Result<Option<PendingRegistration>, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_pending_registration_key(&normalize_email(email));
    let val: Option<String> = redis::cmd("GET")
        .arg(&key)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    match val {
        Some(json_str) => {
            let data = serde_json::from_str::<PendingRegistration>(&json_str)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            Ok(Some(data))
        }
        None => Ok(None),
    }
}

pub async fn remove_pending_registration(pool: &RedisPool, email: &str) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    let key = redis_keys::global_pending_registration_key(&normalize_email(email));
    let _: () = redis::cmd("DEL")
        .arg(&key)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;

    Ok(())
}

pub async fn update_pending_registration_attempts(
    pool: &RedisPool,
    email: &str,
    mut registration: PendingRegistration,
    ttl_secs: u64,
) -> Result<u32, AppError> {
    registration.attempts += 1;
    let attempts = registration.attempts;
    if attempts >= 5 {
        let _ = remove_pending_registration(pool, email).await;
    } else {
        store_pending_registration(pool, &registration, ttl_secs).await?;
    }
    Ok(attempts)
}

pub async fn store_social_oauth_state(
    pool: &RedisPool,
    state_hash: &str,
    payload: &PendingSocialOAuthState,
    ttl_secs: u64,
) -> Result<(), AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;
    let key = redis_keys::global_social_oauth_state_key(state_hash);
    let value = serde_json::to_string(payload).map_err(|e| AppError::Internal(e.to_string()))?;
    let _: () = redis::cmd("SETEX")
        .arg(&key)
        .arg(ttl_secs)
        .arg(&value)
        .query_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;
    Ok(())
}

pub async fn consume_social_oauth_state(
    pool: &RedisPool,
    state_hash: &str,
) -> Result<Option<PendingSocialOAuthState>, AppError> {
    let mut conn = pool
        .get()
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;
    let key = redis_keys::global_social_oauth_state_key(state_hash);
    let val: Option<String> = redis::Script::new(CONSUME_GET_DEL_SCRIPT)
        .key(&key)
        .invoke_async(&mut conn)
        .await
        .map_err(|e| AppError::Redis(e.to_string()))?;
    match val {
        Some(json_str) => {
            let data = serde_json::from_str::<PendingSocialOAuthState>(&json_str)
                .map_err(|e| AppError::Internal(e.to_string()))?;
            Ok(Some(data))
        }
        None => Ok(None),
    }
}
