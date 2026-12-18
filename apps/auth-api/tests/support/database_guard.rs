pub fn is_test_database(name: &str) -> bool {
    name.ends_with("_test")
}

pub async fn require_test_database(pool: &sqlx::PgPool) {
    let name: String = sqlx::query_scalar("SELECT current_database()")
        .fetch_one(pool)
        .await
        .expect("verify integration database");
    assert!(
        is_test_database(&name),
        "TEST_DATABASE_URL must point to a disposable PostgreSQL database ending in _test"
    );
}
