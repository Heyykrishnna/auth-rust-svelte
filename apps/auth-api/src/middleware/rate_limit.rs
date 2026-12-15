use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{HeaderMap, Request, StatusCode};
use axum::middleware::{from_fn, FromFnLayer, Next};
use axum::response::{IntoResponse, Response};
use axum::Extension;
use ipnet::IpNet;
use std::collections::HashMap;
use std::future::Future;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::pin::Pin;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use crate::services::metrics;
use crate::services::tokens::hash_token;
use crate::AppState;

type LimitFuture = Pin<Box<dyn Future<Output = Response> + Send>>;
type LimitHandler = fn(Extension<AppState>, Request<Body>, Next) -> LimitFuture;
type RateLimitLayer = FromFnLayer<LimitHandler, (), (Extension<AppState>, Request<Body>)>;

const LOCAL_FALLBACK_MAX_ENTRIES: usize = 10_000;

const LIMIT_SCRIPT: &str = r#"
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000000 + tonumber(time[2])
local interval = tonumber(ARGV[1])
local capacity = tonumber(ARGV[2])
local previous = tonumber(redis.call('GET', KEYS[1]) or now)
local next = math.max(previous, now) + interval
local wait = next - capacity * interval - now
if wait > 0 then return math.ceil(wait / 1000000) end
redis.call('SET', KEYS[1], next, 'PX', math.ceil(capacity * interval / 1000))
return 0
"#;

#[derive(Clone, Copy)]
struct LocalGcraEntry {
    tat_micros: u128,
    expires_at: Instant,
}

static LOCAL_FALLBACK_STORE: OnceLock<Mutex<HashMap<String, LocalGcraEntry>>> = OnceLock::new();
static LOCAL_FALLBACK_EPOCH: OnceLock<Instant> = OnceLock::new();

fn local_gcra_check(key: &str, rate: u32, capacity: u32) -> i64 {
    let epoch = *LOCAL_FALLBACK_EPOCH.get_or_init(Instant::now);
    let now_instant = Instant::now();
    let now = now_instant.saturating_duration_since(epoch).as_micros();
    let interval = (1_000_000_u128) / u128::from(rate.max(1));
    let burst_window = u128::from(capacity.max(1)) * interval;
    let ttl = Duration::from_micros(burst_window.min(u128::from(u64::MAX)) as u64);

    let store = LOCAL_FALLBACK_STORE.get_or_init(|| Mutex::new(HashMap::new()));
    let Ok(mut map) = store.lock() else {
        return 0;
    };

    if map.len() >= LOCAL_FALLBACK_MAX_ENTRIES {
        map.retain(|_, entry| entry.expires_at > now_instant);
        if map.len() >= LOCAL_FALLBACK_MAX_ENTRIES {
            map.clear();
        }
    }

    let previous = map
        .get(key)
        .filter(|entry| entry.expires_at > now_instant)
        .map(|entry| entry.tat_micros)
        .unwrap_or(now);

    let next = previous.max(now) + interval;
    let threshold = now + burst_window;
    if next > threshold {
        let wait_micros = next - threshold;
        return wait_micros.div_ceil(1_000_000) as i64;
    }

    map.insert(
        key.to_string(),
        LocalGcraEntry {
            tat_micros: next,
            expires_at: now_instant + ttl,
        },
    );
    0
}

pub fn trusted_proxy_ranges() -> Result<Vec<IpNet>, String> {
    let raw = std::env::var("TRUSTED_PROXY_CIDRS").unwrap_or_default();
    parse_trusted_proxy_ranges(&raw)
}

pub fn parse_trusted_proxy_ranges(raw: &str) -> Result<Vec<IpNet>, String> {
    raw.split(',')
        .map(str::trim)
        .filter(|entry| !entry.is_empty())
        .map(|entry| {
            entry
                .parse::<IpNet>()
                .map_err(|_| "TRUSTED_PROXY_CIDRS contains an invalid CIDR".to_string())
        })
        .collect()
}

#[derive(Clone, Copy)]
pub struct ResolvedClientIp(pub IpAddr);

pub fn resolve_client_ip(
    headers: &HeaderMap,
    peer: IpAddr,
    trusted: &[IpNet],
) -> Result<IpAddr, StatusCode> {
    let mut current = peer.to_canonical();
    if !trusted.iter().any(|range| range.contains(&current)) {
        return Ok(current);
    }
    let Some(forwarded) = headers.get("x-forwarded-for") else {
        return Ok(current);
    };
    let raw = forwarded.to_str().map_err(|_| StatusCode::BAD_REQUEST)?;
    let hops: Vec<_> = raw.split(',').collect();
    if hops.len() > 32 {
        return Err(StatusCode::BAD_REQUEST);
    }
    for hop in hops.iter().rev() {
        if !trusted.iter().any(|range| range.contains(&current)) {
            break;
        }
        current = hop
            .trim()
            .parse::<IpAddr>()
            .map_err(|_| StatusCode::BAD_REQUEST)?
            .to_canonical();
    }
    Ok(current)
}

pub fn extract_request_ip(
    headers: &HeaderMap,
    resolved: Option<ResolvedClientIp>,
) -> Option<String> {
    if let Some(ResolvedClientIp(ip)) = resolved {
        return Some(ip.to_string());
    }
    let trusted = trusted_proxy_ranges().ok()?;
    if trusted.is_empty() {
        return None;
    }
    resolve_client_ip(headers, IpAddr::V4(Ipv4Addr::LOCALHOST), &trusted)
        .ok()
        .map(|ip| ip.to_string())
}

pub fn auth_rate_limit_layer() -> RateLimitLayer {
    from_fn(auth_limit as LimitHandler)
}
pub fn sensitive_rate_limit_layer() -> RateLimitLayer {
    from_fn(sensitive_limit as LimitHandler)
}
pub fn api_rate_limit_layer() -> RateLimitLayer {
    from_fn(api_limit as LimitHandler)
}

fn auth_limit(
    Extension(state): Extension<AppState>,
    request: Request<Body>,
    next: Next,
) -> LimitFuture {
    Box::pin(limit(state, request, next, "auth", 2, 5))
}
fn sensitive_limit(
    Extension(state): Extension<AppState>,
    request: Request<Body>,
    next: Next,
) -> LimitFuture {
    Box::pin(limit(state, request, next, "sensitive", 1, 3))
}
fn api_limit(
    Extension(state): Extension<AppState>,
    request: Request<Body>,
    next: Next,
) -> LimitFuture {
    Box::pin(limit(state, request, next, "api", 20, 60))
}

fn fail_closed_on_sensitive_redis_outage() -> bool {
    std::env::var("RATE_LIMIT_FAIL_CLOSED_SENSITIVE")
        .ok()
        .map(|val| {
            matches!(
                val.trim().to_ascii_lowercase().as_str(),
                "1" | "true" | "yes"
            )
        })
        .unwrap_or(false)
}

async fn limit(
    state: AppState,
    mut request: Request<Body>,
    next: Next,
    scope: &str,
    rate: u32,
    capacity: u32,
) -> Response {
    static TRUSTED: OnceLock<Result<Vec<IpNet>, String>> = OnceLock::new();
    let Ok(trusted) = TRUSTED.get_or_init(trusted_proxy_ranges) else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    let peer_ip = request
        .extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|ConnectInfo(addr)| addr.ip())
        .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST));
    let ip = match resolve_client_ip(request.headers(), peer_ip, trusted) {
        Ok(ip) => ip,
        Err(status) => return status.into_response(),
    };
    let plane = request
        .uri()
        .path()
        .split('/')
        .filter(|part| !part.is_empty())
        .take(2)
        .collect::<Vec<_>>()
        .join("/");
    let key = format!(
        "auth:limit:v1:{scope}:{}",
        hash_token(&format!("{plane}:{ip}"))
    );

    let started = Instant::now();
    let redis_outcome: Result<i64, String> = match state.redis.get().await {
        Ok(mut connection) => redis::Script::new(LIMIT_SCRIPT)
            .key(&key)
            .arg(1_000_000 / rate)
            .arg(capacity)
            .invoke_async(&mut connection)
            .await
            .map_err(|err| err.to_string()),
        Err(err) => Err(err.to_string()),
    };

    let outcome = match redis_outcome {
        Ok(wait) => {
            metrics::record_redis_op("rate_limit", started.elapsed().as_secs_f64(), false);
            wait
        }
        Err(err) => {
            metrics::record_redis_op("rate_limit", started.elapsed().as_secs_f64(), true);
            tracing::warn!(
                scope = scope,
                error = %err,
                "Redis rate limiter unavailable; falling back to bounded local GCRA limiter"
            );
            if scope == "sensitive" && fail_closed_on_sensitive_redis_outage() {
                return StatusCode::SERVICE_UNAVAILABLE.into_response();
            }
            local_gcra_check(&key, rate, capacity)
        }
    };

    if outcome == 0 {
        request.extensions_mut().insert(ResolvedClientIp(ip));
        next.run(request).await
    } else {
        (
            StatusCode::TOO_MANY_REQUESTS,
            [("retry-after", outcome.to_string())],
            "Too many requests",
        )
            .into_response()
    }
}
