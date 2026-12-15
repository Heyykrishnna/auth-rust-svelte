use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use serde_json::json;

use crate::errors::AppError;
use crate::handlers::login::LoginResponse;
use crate::services::authentication::{self, AuthContext};
use crate::services::cookies::attach_auth_cookies;
use crate::AppState;

pub async fn oidc_url(
    State(state): State<AppState>,
    Path(provider): Path<String>,
) -> Result<Json<serde_json::Value>, AppError> {
    let ctx = AuthContext {
        config: &state.config,
        db: &state.db,
        redis: &state.redis,
    };

    let url = authentication::get_oidc_authorization_url(ctx, &provider).await?;
    Ok(Json(json!({ "authorization_url": url })))
}

pub async fn oidc_callback(
    State(state): State<AppState>,
    resolved: Option<axum::extract::Extension<crate::middleware::rate_limit::ResolvedClientIp>>,
    jar: CookieJar,
    headers: HeaderMap,
    Path(provider): Path<String>,
    Json(body): Json<serde_json::Value>,
) -> Result<(CookieJar, Json<LoginResponse>), AppError> {
    let code = body["code"].as_str().unwrap_or("").to_string();
    let state_param = body["state"].as_str().unwrap_or("").to_string();

    let user_agent = headers
        .get("user-agent")
        .and_then(|h| h.to_str().ok())
        .map(String::from);
    let ip_address = crate::middleware::rate_limit::extract_request_ip(
        &headers,
        resolved.map(|axum::extract::Extension(r)| r),
    );

    let ctx = AuthContext {
        config: &state.config,
        db: &state.db,
        redis: &state.redis,
    };

    let (user, tokens) = authentication::handle_oidc_callback(
        ctx,
        &provider,
        code,
        state_param,
        user_agent,
        ip_address,
    )
    .await?;

    let jar = attach_auth_cookies(
        jar,
        &state.config,
        tokens.access_token.clone(),
        tokens.refresh_token.clone(),
    );

    Ok((
        jar,
        Json(LoginResponse {
            user,
            tokens,
            message: "Login successful".to_string(),
        }),
    ))
}
