use crate::store::{read_json, write_json};
use anyhow::{anyhow, bail, ensure, Context, Result};
use chrono::{DateTime, Duration as TimeDelta, Utc};
use reqwest::blocking::{Client, RequestBuilder};
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    io::Read,
    path::{Path, PathBuf},
    time::Duration,
};

const RECONNECT: &str = "Google 授权已失效，请重新连接。";
const BUNDLED_CLIENT: Option<&str> = option_env!("PERSONAL_HEALTH_GOOGLE_OAUTH_CLIENT_JSON");
#[cfg(desktop)]
const LOCATION_SCOPE: &str = "https://www.googleapis.com/auth/googlehealth.location.readonly";
#[cfg(desktop)]
const LOGIN_SCOPES: [&str; 4] = [
    "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
    "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
    "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
    LOCATION_SCOPE,
];

pub struct Google {
    dir: PathBuf,
    http: Client,
}

impl Google {
    pub fn new(dir: PathBuf) -> Result<Self> {
        Ok(Self {
            dir,
            http: Client::builder()
                .timeout(Duration::from_secs(90))
                .redirect(reqwest::redirect::Policy::none())
                .build()?,
        })
    }
    // Separate handle for each call, so two portable windows cannot rotate a token concurrently.
    fn token_lock(&self) -> Result<File> {
        fs::create_dir_all(&self.dir)?;
        Ok(File::options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.dir.join("auth.lock"))?)
    }
    fn exchange(&self, config: &Value, grant: &[(&str, &str)], previous: &Value) -> Result<Value> {
        let client = &config["installed"];
        let mut form = grant.to_vec();
        form.extend([
            ("client_id", client["client_id"].as_str().unwrap()),
            ("client_secret", client["client_secret"].as_str().unwrap()),
        ]);
        let response = self
            .http
            .post("https://oauth2.googleapis.com/token")
            .form(&form)
            .send()
            .context("无法连接 Google 授权服务。")?;
        ensure!(response.status().is_success(), "{RECONNECT}");
        let body: Value = response.json().context("Google 授权响应无效。")?;
        let access = body["access_token"]
            .as_str()
            .filter(|v| !v.is_empty())
            .context(RECONNECT)?;
        let refresh = body["refresh_token"]
            .as_str()
            .or(previous["refresh_token"].as_str())
            .context(RECONNECT)?;
        let seconds = body["expires_in"]
            .as_i64()
            .filter(|v| (1..=86400).contains(v))
            .context(RECONNECT)?;
        let scopes = body["scope"]
            .as_str()
            .map(|s| json!(s.split_whitespace().collect::<Vec<_>>()))
            .unwrap_or_else(|| previous["scopes"].clone());
        Ok(
            json!({"access_token":access, "refresh_token":refresh, "token_type":"Bearer", "scopes":scopes,
            "expiry": (Utc::now()+TimeDelta::seconds(seconds)).to_rfc3339()}),
        )
    }
    fn token(&self, rejected: Option<&str>) -> Result<String> {
        let lock = self.token_lock()?;
        lock.lock()?;
        let file = self.dir.join("credentials.json");
        let mut stored = read_json(&file).context("请先连接 Google Health。")?;
        let fresh = stored["expiry"]
            .as_str()
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .is_some_and(|t| t > Utc::now() + TimeDelta::seconds(60));
        if !fresh
            || stored["access_token"].as_str().is_none()
            || stored["access_token"].as_str() == rejected
        {
            let refresh = stored["refresh_token"].as_str().context(RECONNECT)?;
            stored = self.exchange(
                &client_config(&self.dir, BUNDLED_CLIENT).context(RECONNECT)?,
                &[("grant_type", "refresh_token"), ("refresh_token", refresh)],
                &stored,
            )?;
            write_json(&file, &stored)?;
        }
        Ok(stored["access_token"]
            .as_str()
            .context(RECONNECT)?
            .to_owned())
    }
    pub fn read(
        &self,
        resource: &str,
        query: &[(String, String)],
        body: Option<Value>,
    ) -> Result<String> {
        // Only these read operations can use the locally held bearer token.
        let allowed = match resource.split('/').collect::<Vec<_>>().as_slice() {
            ["identity"] => body.is_none(),
            ["dataTypes", "steps"
            | "heart-rate"
            | "active-zone-minutes"
            | "active-minutes"
            | "time-in-heart-rate-zone"
            | "active-energy-burned"
            | "total-calories"
            | "distance", "dataPoints:dailyRollUp"] => body.is_some(),
            ["dataTypes", "steps" | "heart-rate", "dataPoints:rollUp"] => body.is_some(),
            ["dataTypes", "sleep"
            | "weight"
            | "height"
            | "exercise"
            | "daily-resting-heart-rate"
            | "daily-heart-rate-variability"
            | "daily-sleep-temperature-derivations"
            | "daily-respiratory-rate"
            | "daily-oxygen-saturation"
            | "sedentary-period"
            | "swim-lengths-data", "dataPoints"]
            | ["dataTypes", "exercise" | "daily-heart-rate-zones", "dataPoints:reconcile"] => {
                body.is_none()
            }
            ["dataTypes", "exercise", "dataPoints", id] => {
                let id = id.strip_suffix(":exportExerciseTcx").unwrap_or(id);
                body.is_none() && !id.is_empty() && id.bytes().all(|c| c.is_ascii_digit())
            }
            _ => false,
        };
        ensure!(allowed, "无效的 Google Health 请求。");
        let url = format!("https://health.googleapis.com/v4/users/me/{resource}");
        let request = || -> RequestBuilder {
            match &body {
                Some(b) => self.http.post(&url).json(b),
                None => self.http.get(&url),
            }
            .query(query)
        };
        let mut token = self.token(None)?;
        let mut refreshed = false;
        let mut retries = 0;
        let response = loop {
            let response = request().bearer_auth(&token).send();
            let status = response.as_ref().ok().map(|r| r.status().as_u16());
            if status == Some(401) && !refreshed {
                token = self.token(Some(&token))?;
                refreshed = true;
                continue;
            }
            if matches!(status, None | Some(429 | 500..=599)) && retries < 3 {
                let retry_after = response
                    .as_ref()
                    .ok()
                    .and_then(|r| r.headers().get("retry-after"))
                    .and_then(|v| v.to_str().ok()?.parse::<u64>().ok());
                let delay = retry_after.unwrap_or(0).max(1 << retries);
                if delay <= 60 {
                    std::thread::sleep(Duration::from_secs(delay));
                    retries += 1;
                    continue;
                }
            }
            break response
                .context("无法连接 Google Health，请检查网络。")?
                .error_for_status()?;
        };
        let mut text = String::new();
        response
            .take(16 * 1024 * 1024 + 1)
            .read_to_string(&mut text)
            .context("Google Health 数据读取失败。")?;
        ensure!(text.len() <= 16 * 1024 * 1024, "本次响应过大。");
        Ok(text)
    }

    #[cfg(desktop)]
    pub fn login(&self, require_gps: bool) -> Result<()> {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
        use sha2::{Digest, Sha256};
        use url::Url;
        let lock = self.token_lock()?;
        lock.try_lock()
            .map_err(|_| anyhow!("已有连接正在进行，请稍后重试。"))?;
        let config = client_config(&self.dir, BUNDLED_CLIENT)?;

        let server = tiny_http::Server::http(("127.0.0.1", 0))
            .map_err(|_| anyhow!("无法打开本机授权回调端口。"))?;
        let redirect = format!("http://{}/", server.server_addr());
        let random = || -> Result<String> {
            let mut bytes = [0; 32];
            getrandom::fill(&mut bytes).map_err(|_| anyhow!("无法生成授权校验码。"))?;
            Ok(URL_SAFE_NO_PAD.encode(bytes))
        };
        let state = random()?;
        let verifier = random()?;
        let mut url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth")?;
        url.query_pairs_mut().extend_pairs([
            (
                "client_id",
                config["installed"]["client_id"].as_str().unwrap(),
            ),
            ("response_type", "code"),
            ("redirect_uri", &redirect),
            ("scope", &LOGIN_SCOPES.join(" ")),
            ("state", &state),
            ("code_challenge_method", "S256"),
            (
                "code_challenge",
                &URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes())),
            ),
            ("access_type", "offline"),
            ("prompt", "consent"),
        ]);
        open::that_detached(url.as_str()).context("无法打开系统浏览器。")?;
        let code = wait_for_code(server, &state)?;
        let result = self.exchange(
            &config,
            &[
                ("grant_type", "authorization_code"),
                ("code", &code),
                ("redirect_uri", &redirect),
                ("code_verifier", &verifier),
            ],
            &json!({"scopes": LOGIN_SCOPES}),
        )?;
        validate_login_scopes(&result["scopes"], require_gps)?;
        write_json(&self.dir.join("credentials.json"), &result)
    }
}

#[cfg(desktop)]
fn validate_login_scopes(scopes: &Value, require_gps: bool) -> Result<()> {
    let granted = scopes.as_array().context("Google 未返回授权权限。")?;
    let has_scope = |scope| granted.iter().any(|value| value.as_str() == Some(scope));
    ensure!(
        LOGIN_SCOPES
            .into_iter()
            .filter(|scope| *scope != LOCATION_SCOPE)
            .all(has_scope),
        "未授予所需的只读权限，请重新连接。"
    );
    ensure!(
        !require_gps || has_scope(LOCATION_SCOPE),
        "未授予运动 GPS 的位置只读权限。"
    );
    Ok(())
}

fn client_config(dir: &Path, bundled: Option<&str>) -> Result<Value> {
    let valid = |config: &Value| {
        ["client_id", "client_secret"].iter().all(|key| {
            config["installed"][key]
                .as_str()
                .is_some_and(|value| !value.trim().is_empty())
        })
    };
    if let Some(local) = read_json(&dir.join("client_secret.json"))
        .ok()
        .filter(valid)
    {
        return Ok(local);
    }
    bundled
        .and_then(|value| serde_json::from_str(value).ok())
        .filter(valid)
        .with_context(|| {
            format!(
                "此版本未内置 Google 客户端配置。请将 Google Desktop app 客户端 JSON 保存为 {}，再点击「重新连接」。",
                dir.join("client_secret.json").display()
            )
        })
}

#[cfg(desktop)]
fn wait_for_code(server: tiny_http::Server, state: &str) -> Result<String> {
    use tiny_http::{Method, Response};
    let base = url::Url::parse(&format!("http://{}/", server.server_addr()))?;
    let deadline = std::time::Instant::now() + Duration::from_secs(300);
    while let Some(remaining) = deadline.checked_duration_since(std::time::Instant::now()) {
        let Some(request) = server.recv_timeout(remaining)? else {
            break;
        };
        let params = base
            .join(request.url())
            .ok()
            .filter(|url| {
                request.method() == &Method::Get
                    && url.origin() == base.origin()
                    && url.path() == "/"
            })
            .map(|url| {
                url.query_pairs()
                    .into_owned()
                    .collect::<std::collections::HashMap<_, _>>()
            })
            .unwrap_or_default();
        if params.get("state").map(String::as_str) != Some(state) {
            let _ = request.respond(Response::empty(400));
            continue;
        }
        let response =
            Response::from_string("已收到 Google 的授权结果，可以关闭此页并返回 KeepPace。")
                .with_header(
                    "Cache-Control: no-store"
                        .parse::<tiny_http::Header>()
                        .unwrap(),
                )
                .with_header(
                    "Referrer-Policy: no-referrer"
                        .parse::<tiny_http::Header>()
                        .unwrap(),
                );
        let _ = request.respond(response);
        if params.contains_key("error") {
            bail!("Google 授权已取消或被拒绝。");
        }
        return params
            .get("code")
            .filter(|s| !s.is_empty())
            .cloned()
            .context("Google 没有返回授权码。");
    }
    bail!("Google 授权等待超时，请重新连接。")
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;

    #[test]
    fn login_requests_location_and_allows_ordinary_sync_if_location_is_declined() {
        let basic_scopes: Vec<_> = LOGIN_SCOPES
            .into_iter()
            .filter(|scope| *scope != LOCATION_SCOPE)
            .collect();

        assert!(validate_login_scopes(&json!(LOGIN_SCOPES), true).is_ok());
        assert!(validate_login_scopes(&json!(basic_scopes), false).is_ok());
        assert!(validate_login_scopes(&json!(basic_scopes), true).is_err());
        assert!(validate_login_scopes(&json!([LOCATION_SCOPE]), false).is_err());
    }

    #[test]
    fn prefers_existing_client_and_uses_bundled_client_if_local_config_is_unavailable() {
        let dir = tempfile::tempdir().unwrap();
        let bundled = json!({"installed": {"client_id": "bundled", "client_secret": "sample"}});
        let local = json!({"installed": {"client_id": "local", "client_secret": "sample"}});
        let bundled_json = bundled.to_string();
        let file = dir.path().join("client_secret.json");

        assert!(client_config(dir.path(), None).is_err());
        assert_eq!(
            client_config(dir.path(), Some(&bundled_json)).unwrap(),
            bundled
        );
        assert!(!file.exists());

        fs::write(&file, "invalid JSON").unwrap();
        assert_eq!(
            client_config(dir.path(), Some(&bundled_json)).unwrap(),
            bundled
        );

        write_json(&file, &local).unwrap();
        assert_eq!(
            client_config(dir.path(), Some(&bundled_json)).unwrap(),
            local
        );
        assert_eq!(client_config(dir.path(), None).unwrap(), local);
    }

    #[test]
    fn callback_ignores_unrelated_requests_and_handles_consent_or_denial() {
        let http = Client::builder().no_proxy().build().unwrap();
        for result in ["code=sample", "error=access_denied"] {
            let server = tiny_http::Server::http(("127.0.0.1", 0)).unwrap();
            let base = format!("http://{}", server.server_addr());
            let worker = std::thread::spawn(move || wait_for_code(server, "expected"));
            for invalid in [
                "/favicon.ico",
                "/?state=wrong&code=sample",
                "/other?state=expected",
            ] {
                assert_eq!(
                    http.get(format!("{base}{invalid}"))
                        .send()
                        .unwrap()
                        .status(),
                    400
                );
            }
            assert!(http
                .get(format!("{base}/?state=expected&{result}"))
                .send()
                .unwrap()
                .status()
                .is_success());
            let received = worker.join().unwrap();
            if result.starts_with("code=") {
                assert_eq!(received.unwrap(), "sample");
            } else {
                assert!(received.is_err());
            }
        }
    }
}
