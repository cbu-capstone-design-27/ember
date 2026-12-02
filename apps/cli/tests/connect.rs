//! `ember connect github` end to end: the built binary against a fake web app on 127.0.0.1 (EMBER-162).
//!
//! No database is needed. Every run gets its own EMBER_CONFIG_DIR with a stored sign-in.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::process::{Command, Output};
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use std::sync::atomic::{AtomicUsize, Ordering};

const TOKEN: &str = "tok_9f8e7d6c5b4a";

#[derive(Clone, Debug)]
struct Request {
    method: String,
    path: String,
    authorization: Option<String>,
}

/// A web app that answers each request with `handler(request)`.
struct FakeWebApp {
    url: String,
    requests: Arc<Mutex<Vec<Request>>>,
}

impl FakeWebApp {
    fn start(handler: impl Fn(&Request) -> (u16, String) + Send + 'static) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let requests = Arc::new(Mutex::new(Vec::new()));
        let seen = Arc::clone(&requests);
        // Runs until the test process exits
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { continue };
                let request = read_request(&mut stream);
                seen.lock().unwrap().push(request.clone());
                let (status, body) = handler(&request);
                let _ = write!(
                    stream,
                    "HTTP/1.1 {status} X\r\ncontent-type: application/json\r\n\
                     content-length: {}\r\nconnection: close\r\n\r\n{body}",
                    body.len()
                );
            }
        });
        FakeWebApp { url, requests }
    }

    fn requests(&self) -> Vec<Request> {
        self.requests.lock().unwrap().clone()
    }
}

fn read_request(stream: &mut std::net::TcpStream) -> Request {
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).unwrap();
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("").to_string();
    let (mut authorization, mut length) = (None, 0);
    loop {
        line.clear();
        reader.read_line(&mut line).unwrap();
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            match name.to_ascii_lowercase().as_str() {
                "authorization" => authorization = Some(value.trim().to_string()),
                "content-length" => length = value.trim().parse().unwrap_or(0),
                _ => {}
            }
        }
    }
    let mut body = vec![0; length];
    reader.read_exact(&mut body).unwrap();
    Request {
        method,
        path,
        authorization,
    }
}

fn signed_in(dir: &Path, url: &str) {
    let credentials = json!({ "url": url, "token": TOKEN, "email": "ada@example.com" });
    std::fs::write(dir.join("credentials.json"), credentials.to_string()).unwrap();
}

fn ember(dir: &Path, args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_ember"))
        .args(args)
        .env("EMBER_CONFIG_DIR", dir)
        .env_remove("EMBER_URL")
        .output()
        .expect("run ember")
}

fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

fn stderr(output: &Output) -> String {
    String::from_utf8_lossy(&output.stderr).into_owned()
}

fn ok(value: Value) -> (u16, String) {
    (200, value.to_string())
}

const LINK: &str = "https://ember.example/connect/github?organization=org_1";

/// What the web app answers for an organization, with the pieces a test changes.
fn status(role: &str, available: bool, accounts: &[&str]) -> Value {
    let can_connect = role == "owner" || role == "admin";
    json!({
        "organization": { "id": "org_1", "name": "Kestrel Labs", "slug": "kestrel-labs", "tenant": "kestrel-labs" },
        "role": role,
        "canConnect": can_connect,
        "available": available,
        "connections": accounts.iter().map(|a| json!({ "accountId": "1001", "label": a, "connectedAt": "2026-12-01T10:00:00.000Z" })).collect::<Vec<_>>(),
        "connectUrl": if can_connect && available { json!(LINK) } else { Value::Null },
    })
}

/// A web app whose n-th answer (counting from 0) is `answer(n)`. Only TOKEN gets one.
fn web_app(
    answer: impl Fn(usize) -> (u16, String) + Send + 'static,
) -> (tempfile::TempDir, FakeWebApp) {
    let seen = AtomicUsize::new(0);
    let app = FakeWebApp::start(move |request| {
        if request.authorization.as_deref() != Some(&format!("Bearer {TOKEN}")) {
            return (401, r#"{"error":"unauthorized"}"#.into());
        }
        match (request.method.as_str(), request.path.as_str()) {
            ("GET", "/api/connect/github") => answer(seen.fetch_add(1, Ordering::SeqCst)),
            _ => (404, "{}".into()),
        }
    });
    let dir = tempfile::tempdir().unwrap();
    signed_in(dir.path(), &app.url);
    (dir, app)
}

fn connect(dir: &Path, extra: &[&str]) -> Output {
    let mut args = vec!["connect", "github", "--no-browser", "--poll-ms", "10"];
    args.extend_from_slice(extra);
    ember(dir, &args)
}

#[test]
fn already_connected_says_so_and_stops_without_waiting() {
    let (dir, app) = web_app(|_| ok(status("owner", true, &["kestrel-labs", "photon-org"])));
    let out = connect(dir.path(), &[]);
    assert!(out.status.success(), "{}", stderr(&out));
    let text = stdout(&out);
    assert!(
        text.contains("already connected to Kestrel Labs (kestrel-labs): kestrel-labs, photon-org"),
        "{text}"
    );
    assert!(
        !text.contains(LINK),
        "no install link when it is connected: {text}"
    );
    assert_eq!(app.requests().len(), 1, "it did not poll");
    assert_eq!(
        app.requests()[0].authorization.as_deref(),
        Some(format!("Bearer {TOKEN}").as_str())
    );
}

#[test]
fn prints_the_link_waits_and_confirms_when_the_connection_appears() {
    // The first answer is the check before the link; the browser finishes after the third
    let (dir, app) = web_app(|n| {
        ok(status(
            "owner",
            true,
            if n < 3 { &[] } else { &["kestrel-labs"] },
        ))
    });
    let out = connect(dir.path(), &[]);
    assert!(out.status.success(), "{}", stderr(&out));
    let text = stdout(&out);
    assert!(
        text.contains("Connecting GitHub to Kestrel Labs (kestrel-labs)"),
        "{text}"
    );
    assert!(text.contains(LINK), "{text}");
    assert!(
        text.contains("Connected GitHub (kestrel-labs) to Kestrel Labs (kestrel-labs)."),
        "{text}"
    );
    assert_eq!(app.requests().len(), 4);
}

#[test]
fn a_member_is_told_who_can_connect_and_gets_no_link() {
    let (dir, _app) = web_app(|_| ok(status("member", true, &[])));
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(stderr(&out).contains("Only an owner or admin of Kestrel Labs (kestrel-labs) can connect GitHub, and you are a member"), "{}", stderr(&out));
    assert!(!stdout(&out).contains(LINK));
}

#[test]
fn a_web_app_without_the_github_app_says_so() {
    let (dir, _app) = web_app(|_| ok(status("owner", false, &[])));
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("no GitHub App set up"),
        "{}",
        stderr(&out)
    );
}

#[test]
fn gives_up_with_a_clear_error_after_the_wait() {
    let (dir, _app) = web_app(|_| ok(status("owner", true, &[])));
    let started = std::time::Instant::now();
    let out = connect(dir.path(), &["--wait", "1"]);
    assert_eq!(out.status.code(), Some(1));
    let message = stderr(&out);
    assert!(message.contains("Timed out after 1 s"), "{message}");
    assert!(message.contains("`ember connect github`"), "{message}");
    assert!(started.elapsed() < std::time::Duration::from_secs(10));
}

#[test]
fn one_failed_look_while_waiting_is_not_fatal() {
    let (dir, _app) = web_app(|n| match n {
        0 | 1 => ok(status("owner", true, &[])),
        2 => (500, "{}".into()),
        _ => ok(status("owner", true, &["kestrel-labs"])),
    });
    let out = connect(dir.path(), &[]);
    assert!(out.status.success(), "{}", stderr(&out));
    assert!(
        stdout(&out).contains("Connected GitHub"),
        "{}",
        stdout(&out)
    );
}

#[test]
fn repeated_failures_while_waiting_end_it() {
    let (dir, _app) = web_app(|n| {
        if n == 0 {
            ok(status("owner", true, &[]))
        } else {
            (500, "{}".into())
        }
    });
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(stderr(&out).contains("HTTP 500"), "{}", stderr(&out));
}

#[test]
fn a_token_that_stops_working_while_waiting_ends_it() {
    let (dir, _app) = web_app(|n| {
        if n < 2 {
            ok(status("owner", true, &[]))
        } else {
            (401, r#"{"error":"unauthorized"}"#.into())
        }
    });
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("Run `ember auth login`"),
        "{}",
        stderr(&out)
    );
}

#[test]
fn an_older_web_app_is_named_as_the_problem() {
    let (dir, _app) = web_app(|_| (404, "{}".into()));
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("can't connect GitHub from the CLI"),
        "{}",
        stderr(&out)
    );
}

#[test]
fn needs_a_sign_in() {
    let dir = tempfile::tempdir().unwrap();
    let out = connect(dir.path(), &[]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("Not logged in. Run `ember auth login`"),
        "{}",
        stderr(&out)
    );
}
