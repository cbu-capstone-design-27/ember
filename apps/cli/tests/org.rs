//! `ember org` end to end: the built binary against a fake web app on 127.0.0.1 (EMBER-161).
//!
//! No database is needed. Every run gets its own EMBER_CONFIG_DIR with a stored sign-in.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::process::{Command, Output};
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};

const TOKEN: &str = "tok_9f8e7d6c5b4a";

#[derive(Clone, Debug)]
struct Request {
    method: String,
    path: String,
    authorization: Option<String>,
    body: String,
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
        body: String::from_utf8_lossy(&body).into_owned(),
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

fn body_of(request: &Request) -> Value {
    serde_json::from_str(&request.body).unwrap()
}

fn ok(value: Value) -> (u16, String) {
    (200, value.to_string())
}

fn refused(status: u16, code: &str, message: &str) -> (u16, String) {
    (
        status,
        json!({ "code": code, "message": message }).to_string(),
    )
}

/// The web app as Ada sees it: a personal workspace and two organizations, one active.
fn web_app() -> FakeWebApp {
    FakeWebApp::start(|request| {
        if request.authorization.as_deref() != Some(&format!("Bearer {TOKEN}")) {
            return (401, r#"{"error":"unauthorized"}"#.into());
        }
        match (request.method.as_str(), request.path.as_str()) {
            ("GET", "/api/whoami") => ok(json!({
                "name": "Ada Lovelace",
                "email": "ada@example.com",
                "organizations": [
                    { "name": "Personal", "slug": "u-0123", "tenant": "u-0123", "role": "owner" },
                    { "name": "Kestrel Labs", "slug": "kestrel-labs", "tenant": "ember-development", "role": "owner" },
                    { "name": "Photon", "slug": "photon", "tenant": "photon", "role": "member" },
                ],
                "active": "photon",
            })),
            ("POST", "/api/auth/organization/create") => {
                let body = body_of(request);
                if body["slug"] == "taken" {
                    return refused(
                        400,
                        "ORGANIZATION_ALREADY_EXISTS",
                        "That slug is taken. Pick another.",
                    );
                }
                ok(json!({
                    "id": "org_new", "name": body["name"], "slug": body["slug"], "tenant": body["slug"],
                }))
            }
            ("GET", "/api/auth/organization/get-invitation?id=inv_good") => ok(json!({
                "id": "inv_good", "organizationName": "Photon", "organizationSlug": "photon", "role": "member",
            })),
            ("GET", "/api/auth/organization/get-invitation?id=inv_other") => refused(
                403,
                "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
                "not you",
            ),
            ("GET", path) if path.starts_with("/api/auth/organization/get-invitation") => {
                (400, r#"{"message":"Invitation not found!"}"#.into())
            }
            ("POST", "/api/auth/organization/accept-invitation") => {
                ok(json!({ "invitation": { "id": "inv_good" }, "member": { "role": "member" } }))
            }
            ("GET", "/api/auth/organization/list") => ok(json!([
                { "id": "u-0123", "name": "Personal", "slug": "u-0123" },
                { "id": "org_kestrel", "name": "Kestrel Labs", "slug": "kestrel-labs" },
                { "id": "org_photon", "name": "Photon", "slug": "photon" },
            ])),
            ("POST", "/api/auth/organization/leave") => {
                if body_of(request)["organizationId"] == "u-0123" {
                    refused(
                        403,
                        "FORBIDDEN",
                        "Your personal workspace can't be left or deleted.",
                    )
                } else {
                    ok(json!({ "id": "member_1" }))
                }
            }
            _ => (404, "{}".into()),
        }
    })
}

fn setup() -> (tempfile::TempDir, FakeWebApp) {
    let app = web_app();
    let dir = tempfile::tempdir().unwrap();
    signed_in(dir.path(), &app.url);
    (dir, app)
}

// ---- list ----

#[test]
fn list_shows_each_organization_and_marks_the_active_one() {
    let (dir, app) = setup();
    let out = ember(dir.path(), &["org", "list"]);
    assert!(out.status.success(), "{}", stderr(&out));
    let text = stdout(&out);
    assert!(text.contains("SLUG"), "{text}");
    let photon = text.lines().find(|l| l.contains("photon")).unwrap();
    assert!(
        photon.starts_with('*') && photon.contains("member"),
        "{text}"
    );
    let kestrel = text.lines().find(|l| l.contains("kestrel-labs")).unwrap();
    assert!(
        !kestrel.starts_with('*') && kestrel.contains("ember-development"),
        "{text}"
    );
    assert_eq!(
        app.requests()[0].authorization.as_deref(),
        Some(format!("Bearer {TOKEN}").as_str())
    );
}

#[test]
fn list_json_is_machine_readable() {
    let (dir, _app) = setup();
    let out = ember(dir.path(), &["org", "list", "--json"]);
    assert!(out.status.success(), "{}", stderr(&out));
    let value: Value = serde_json::from_str(&stdout(&out)).expect("stdout is JSON");
    assert_eq!(value["active"], "photon");
    let orgs = value["organizations"].as_array().unwrap();
    assert_eq!(orgs.len(), 3);
    assert_eq!(orgs[1]["slug"], "kestrel-labs");
    assert_eq!(orgs[1]["tenant"], "ember-development");
    assert_eq!(orgs[1]["role"], "owner");
    assert_eq!(orgs[1]["active"], false);
    assert_eq!(orgs[2]["active"], true);
}

#[test]
fn list_with_no_organizations_says_how_to_make_one() {
    let app =
        FakeWebApp::start(|_| ok(json!({ "email": "a@b.c", "organizations": [], "active": null })));
    let dir = tempfile::tempdir().unwrap();
    signed_in(dir.path(), &app.url);
    let out = ember(dir.path(), &["org", "list"]);
    assert!(out.status.success());
    assert!(stdout(&out).contains("ember org create"));
    let json = ember(dir.path(), &["org", "list", "--json"]);
    let value: Value = serde_json::from_str(&stdout(&json)).unwrap();
    assert_eq!(value["organizations"], json!([]));
    assert_eq!(value["active"], Value::Null);
}

// ---- create ----

#[test]
fn create_makes_the_slug_from_the_name() {
    let (dir, app) = setup();
    let out = ember(dir.path(), &["org", "create", "Acme Robotics!"]);
    assert!(out.status.success(), "{}", stderr(&out));
    assert!(
        stdout(&out).contains("Created Acme Robotics! (acme-robotics)"),
        "{}",
        stdout(&out)
    );
    let sent = app
        .requests()
        .into_iter()
        .find(|r| r.path.ends_with("/create"))
        .unwrap();
    assert_eq!(sent.method, "POST");
    assert_eq!(
        body_of(&sent),
        json!({ "name": "Acme Robotics!", "slug": "acme-robotics" })
    );
}

#[test]
fn create_takes_a_slug_and_prints_json() {
    let (dir, app) = setup();
    let out = ember(
        dir.path(),
        &["org", "create", "Acme", "--slug", "acme-dev", "--json"],
    );
    assert!(out.status.success(), "{}", stderr(&out));
    let value: Value = serde_json::from_str(&stdout(&out)).unwrap();
    let org = &value["organization"];
    assert_eq!(org["slug"], "acme-dev");
    assert_eq!(org["tenant"], "acme-dev");
    assert_eq!(org["role"], "owner");
    assert_eq!(org["active"], true);
    let sent = app
        .requests()
        .into_iter()
        .find(|r| r.path.ends_with("/create"))
        .unwrap();
    assert_eq!(body_of(&sent)["slug"], "acme-dev");
}

#[test]
fn create_refuses_a_bad_slug_without_asking_the_web_app() {
    let (dir, app) = setup();
    let out = ember(
        dir.path(),
        &["org", "create", "Acme", "--slug", "Not Valid"],
    );
    assert_eq!(out.status.code(), Some(2));
    assert!(stderr(&out).contains("lowercase"), "{}", stderr(&out));
    assert!(app.requests().is_empty());
}

#[test]
fn create_reports_a_taken_slug() {
    let (dir, _app) = setup();
    let out = ember(dir.path(), &["org", "create", "Taken", "--slug", "taken"]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("That slug is taken"),
        "{}",
        stderr(&out)
    );
}

// ---- join ----

#[test]
fn join_accepts_an_invite_link() {
    let (dir, app) = setup();
    let link = format!("{}/invite/inv_good", app.url);
    let out = ember(dir.path(), &["org", "join", &link]);
    assert!(out.status.success(), "{}", stderr(&out));
    assert!(
        stdout(&out).contains("Joined Photon (photon) as member"),
        "{}",
        stdout(&out)
    );
    let accepted = app
        .requests()
        .into_iter()
        .find(|r| r.path.ends_with("/accept-invitation"))
        .unwrap();
    assert_eq!(body_of(&accepted), json!({ "invitationId": "inv_good" }));
}

#[test]
fn join_accepts_a_bare_id_and_prints_json() {
    let (dir, _app) = setup();
    let out = ember(dir.path(), &["org", "join", "inv_good", "--json"]);
    assert!(out.status.success(), "{}", stderr(&out));
    let value: Value = serde_json::from_str(&stdout(&out)).unwrap();
    assert_eq!(value["organization"]["slug"], "photon");
    assert_eq!(value["organization"]["role"], "member");
}

#[test]
fn join_says_why_an_invite_does_not_work() {
    let (dir, app) = setup();
    let gone = ember(dir.path(), &["org", "join", "inv_used"]);
    assert_eq!(gone.status.code(), Some(1));
    assert!(
        stderr(&gone).contains("revoked, has expired, or was already used"),
        "{}",
        stderr(&gone)
    );

    let other = ember(dir.path(), &["org", "join", "inv_other"]);
    assert_eq!(other.status.code(), Some(1));
    assert!(
        stderr(&other).contains("different email"),
        "{}",
        stderr(&other)
    );
    // Neither was accepted
    assert!(
        app.requests()
            .iter()
            .all(|r| !r.path.ends_with("/accept-invitation"))
    );
}

#[test]
fn join_refuses_something_that_is_not_an_invite() {
    let (dir, app) = setup();
    let out = ember(dir.path(), &["org", "join", "not an invite"]);
    assert_eq!(out.status.code(), Some(2));
    assert!(app.requests().is_empty());
}

// ---- leave ----

#[test]
fn leave_finds_the_organization_by_slug() {
    let (dir, app) = setup();
    let out = ember(dir.path(), &["org", "leave", "photon"]);
    assert!(out.status.success(), "{}", stderr(&out));
    assert!(
        stdout(&out).contains("Left Photon (photon)"),
        "{}",
        stdout(&out)
    );
    let left = app
        .requests()
        .into_iter()
        .find(|r| r.path.ends_with("/leave"))
        .unwrap();
    assert_eq!(body_of(&left), json!({ "organizationId": "org_photon" }));

    let json_out = ember(dir.path(), &["org", "leave", "kestrel-labs", "--json"]);
    let value: Value = serde_json::from_str(&stdout(&json_out)).unwrap();
    assert_eq!(value["left"]["slug"], "kestrel-labs");
}

#[test]
fn leave_an_organization_you_are_not_in() {
    let (dir, app) = setup();
    let out = ember(dir.path(), &["org", "leave", "nope"]);
    assert_eq!(out.status.code(), Some(2));
    assert!(
        stderr(&out).contains("not in an organization"),
        "{}",
        stderr(&out)
    );
    assert!(app.requests().iter().all(|r| !r.path.ends_with("/leave")));
}

#[test]
fn leave_passes_on_the_web_apps_refusal() {
    let (dir, _app) = setup();
    let out = ember(dir.path(), &["org", "leave", "u-0123"]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("personal workspace can't be left"),
        "{}",
        stderr(&out)
    );
}

// ---- not signed in ----

#[test]
fn every_command_needs_a_sign_in() {
    let dir = tempfile::tempdir().unwrap();
    for args in [
        vec!["org", "list"],
        vec!["org", "create", "Acme"],
        vec!["org", "join", "inv_good"],
        vec!["org", "leave", "photon"],
    ] {
        let out = ember(dir.path(), &args);
        assert_eq!(out.status.code(), Some(1), "{args:?}");
        assert!(
            stderr(&out).contains("Not logged in. Run `ember auth login`"),
            "{args:?}: {}",
            stderr(&out)
        );
    }
}

#[test]
fn an_expired_token_asks_to_log_in_again() {
    let app = FakeWebApp::start(|_| (401, r#"{"error":"unauthorized"}"#.into()));
    let dir = tempfile::tempdir().unwrap();
    signed_in(dir.path(), &app.url);
    let out = ember(dir.path(), &["org", "leave", "photon"]);
    assert_eq!(out.status.code(), Some(1));
    assert!(
        stderr(&out).contains("Run `ember auth login`"),
        "{}",
        stderr(&out)
    );
}
