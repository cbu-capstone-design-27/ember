//! `ember connect github` (EMBER-162): connect the organization you are signed in to to GitHub.
//!
//! The install itself happens in the browser, in the web app's own Connect GitHub flow (ADR 0010),
//! where GitHub proves the installation belongs to the person. The CLI asks the web app where the
//! organization stands (`GET /api/connect/github`, with the stored token), opens the link it
//! gets back, and asks again every few seconds until the connection shows up.

use std::time::Duration;

use reqwest::{Client, StatusCode};
use serde::Deserialize;
use tokio::time::{Instant, sleep};

use crate::Error;
use crate::auth::{self, Session};

/// How long to wait for the person to finish in the browser. The web app's state cookie lasts 15 minutes.
pub const DEFAULT_WAIT_SECONDS: u64 = 600;
/// Milliseconds between two looks at the web app.
pub const DEFAULT_POLL_MS: u64 = 3000;
/// Answers in a row that can fail while waiting before the CLI gives up. One dropped request shouldn't end a sign-in.
const MAX_FAILURES: u32 = 3;

/// What `GET /api/connect/github` answers (apps/web/src/lib/cli-connect.ts).
#[derive(Deserialize)]
struct Status {
    organization: OrganizationName,
    role: String,
    #[serde(rename = "canConnect")]
    can_connect: bool,
    available: bool,
    connections: Vec<Connection>,
    #[serde(rename = "connectUrl")]
    connect_url: Option<String>,
}

#[derive(Deserialize)]
struct OrganizationName {
    name: String,
    slug: String,
}

#[derive(Deserialize)]
struct Connection {
    label: Option<String>,
    #[serde(rename = "accountId")]
    account_id: String,
}

impl Connection {
    fn name(&self) -> &str {
        self.label.as_deref().unwrap_or(&self.account_id)
    }
}

impl Status {
    fn organization(&self) -> String {
        format!("{} ({})", self.organization.name, self.organization.slug)
    }

    fn accounts(&self) -> String {
        self.connections
            .iter()
            .map(Connection::name)
            .collect::<Vec<_>>()
            .join(", ")
    }
}

pub async fn github(no_browser: bool, wait_seconds: u64, poll_ms: u64) -> Result<(), Error> {
    let session = auth::session()?;
    let client = auth::client()?;
    let status = status(&client, &session).await?;

    // Re-running it with GitHub already connected reports that and stops
    if !status.connections.is_empty() {
        println!(
            "GitHub is already connected to {}: {}.",
            status.organization(),
            status.accounts()
        );
        return Ok(());
    }
    if !status.can_connect {
        return Err(Error::Auth(format!(
            "Only an owner or admin of {} can connect GitHub, and you are a {}. Ask one of them to run this.",
            status.organization(),
            status.role
        )));
    }
    let Some(link) = status.connect_url.as_deref().filter(|_| status.available) else {
        return Err(Error::Auth(format!(
            "{} has no GitHub App set up yet, so GitHub can't be connected from it.",
            session.url
        )));
    };

    println!("Connecting GitHub to {}.", status.organization());
    println!("Install the ember-ingest GitHub App at {link}");
    println!("Log in to the web app in that browser first if it asks.");
    if !no_browser {
        // The server picks this link, so only hand http(s) ones to the system
        let opened = auth::is_http(link) && webbrowser::open(link).is_ok();
        if !opened {
            println!("Could not open a browser. Open the address above yourself.");
        }
    }
    println!("Waiting for you to finish in the browser (Ctrl+C to stop)...");

    let waited = tokio::select! {
        result = wait_for_connection(&client, &session, wait_seconds, poll_ms) => result?,
        _ = tokio::signal::ctrl_c() => {
            return Err(Error::Auth("Stopped. Nothing was connected here; if you already finished in the browser, `ember connect github` will say so.".into()));
        }
    };
    match waited {
        Some(done) => {
            println!(
                "Connected GitHub ({}) to {}.",
                done.accounts(),
                done.organization()
            );
            Ok(())
        }
        None => Err(Error::Auth(format!(
            "Timed out after {} waiting for GitHub to be connected. If you cancelled in the browser, run `ember connect github` to try again. If you finished, run it again to check.",
            describe(wait_seconds)
        ))),
    }
}

/// Looks every `poll_ms` until a connection appears (`Some`) or `wait_seconds` pass (`None`).
async fn wait_for_connection(
    client: &Client,
    session: &Session,
    wait_seconds: u64,
    poll_ms: u64,
) -> Result<Option<Status>, Error> {
    let deadline = Instant::now() + Duration::from_secs(wait_seconds);
    let mut failures = 0;
    while Instant::now() < deadline {
        sleep(Duration::from_millis(poll_ms)).await;
        match status(client, session).await {
            Ok(status) if !status.connections.is_empty() => return Ok(Some(status)),
            Ok(_) => failures = 0,
            // A rejected token won't get better by waiting
            Err(error) if is_rejection(&error) => return Err(error),
            Err(error) => {
                failures += 1;
                if failures >= MAX_FAILURES {
                    return Err(error);
                }
            }
        }
    }
    Ok(None)
}

fn is_rejection(error: &Error) -> bool {
    matches!(error, Error::Auth(message) if message.starts_with("Not logged in"))
}

async fn status(client: &Client, session: &Session) -> Result<Status, Error> {
    let url = &session.url;
    let response = client
        .get(format!("{url}/api/connect/github"))
        .bearer_auth(&session.token)
        .send()
        .await
        .map_err(|error| auth::unreachable(url, &error))?;
    match response.status() {
        StatusCode::UNAUTHORIZED => Err(auth::not_logged_in()),
        StatusCode::NOT_FOUND => Err(Error::Auth(format!(
            "{url} can't connect GitHub from the CLI: it is older than `ember connect`, or you are in no organization. Run `ember org list`."
        ))),
        status if !status.is_success() => Err(Error::Auth(format!(
            "The web app answered HTTP {}.",
            status.as_u16()
        ))),
        _ => response.json().await.map_err(|_| {
            Error::Auth(format!(
                "{url} answered with something unexpected. Is it the Ember web app?"
            ))
        }),
    }
}

fn describe(seconds: u64) -> String {
    if seconds >= 120 && seconds.is_multiple_of(60) {
        format!("{} minutes", seconds / 60)
    } else {
        format!("{seconds} s")
    }
}
