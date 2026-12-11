use std::borrow::Cow;

pub fn init_rust_sentry() -> Option<sentry::ClientInitGuard> {
    let dsn = std::env::var("SENTRY_DSN").ok()?;
    let trimmed = dsn.trim().to_string();
    if trimmed.is_empty() {
        return None;
    }

    let environment: Option<Cow<'static, str>> = std::env::var("SENTRY_ENVIRONMENT")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(Cow::Owned);

    let guard = sentry::init((
        trimmed,
        sentry::ClientOptions {
            release: sentry::release_name!(),
            environment,
            send_default_pii: false,
            ..Default::default()
        },
    ));

    Some(guard)
}

pub fn scrub_sensitive_message(raw: &str) -> String {
    let lower = raw.to_ascii_lowercase();
    if lower.contains("pin") || lower.contains("password") || lower.contains("token") {
        let mut out = String::with_capacity(raw.len());
        let mut run = 0usize;
        for ch in raw.chars() {
            if ch.is_ascii_digit() {
                run += 1;
                if run <= 2 {
                    out.push(ch);
                } else {
                    out.push('*');
                }
            } else {
                run = 0;
                out.push(ch);
            }
        }
        out
    } else {
        raw.to_string()
    }
}

pub fn capture_command_error(command: &str, err: String) -> String {
    let sanitized = scrub_sensitive_message(&err);
    sentry::with_scope(
        |scope| {
            scope.set_tag("tauri.command", command);
        },
        || {
            sentry::capture_message(&sanitized, sentry::Level::Error);
        },
    );
    err
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_none_when_sentry_dsn_is_absent_or_blank() {
        std::env::remove_var("SENTRY_DSN");
        assert!(init_rust_sentry().is_none());
    }

    #[test]
    fn scrubs_pin_digits_from_error_messages() {
        let scrubbed = scrub_sensitive_message("Invalid Supervisor PIN 999999 provided");
        assert!(!scrubbed.contains("999999"));
        assert!(scrubbed.contains("Invalid Supervisor PIN"));
    }
}
