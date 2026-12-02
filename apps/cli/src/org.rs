//! `ember org`: create, join, leave and list organizations (EMBER-161).
//!
//! The same organizations as the web app's Organizations page, through the same Better Auth
//! routes under `/api/auth/organization/`. The stored token is sent as a bearer token, as
//! `ember auth status` does. Every command takes `--json`, so an agent can read the result.

use reqwest::{Client, Method, StatusCode};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::Error;
use crate::auth::{self, Organization, Session};

/// Slugs name the organization's tenant, so they follow the web app's tenant rules (tenant.ts).
const SLUG_MAX_LENGTH: usize = 63;

// ---- list ----

pub async fn list(json: bool) -> Result<(), Error> {
    let session = auth::session()?;
    let who = auth::who_am_i(&auth::client()?, &session.url, &session.token).await?;
    let Some(organizations) = who.organizations else {
        return Err(Error::Auth(format!(
            "{} is older than organizations, so it has none to list.",
            session.url
        )));
    };
    let active = who.active.as_deref();
    if json {
        let items: Vec<Value> = organizations
            .iter()
            .map(|org| organization_json(org, Some(org.slug.as_str()) == active))
            .collect();
        print_json(&json!({ "organizations": items, "active": active }));
        return Ok(());
    }
    if organizations.is_empty() {
        println!("No organizations yet. Create one with `ember org create <name>`.");
        return Ok(());
    }
    let rows: Vec<[String; 5]> = organizations
        .iter()
        .map(|org| {
            [
                if Some(org.slug.as_str()) == active {
                    "*"
                } else {
                    ""
                }
                .to_string(),
                org.slug.clone(),
                org.name.clone(),
                org.role.clone().unwrap_or_default(),
                org.tenant.clone().unwrap_or_default(),
            ]
        })
        .collect();
    print_table(["", "SLUG", "NAME", "ROLE", "TENANT"], &rows);
    println!("\n* is the organization this sign-in works in.");
    Ok(())
}

// ---- create ----

pub async fn create(name: String, slug: Option<String>, json: bool) -> Result<(), Error> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err(Error::Config("The organization needs a name.".into()));
    }
    let slug = match slug {
        Some(slug) => slug,
        None => slug_from_name(&name).ok_or_else(|| {
            Error::Config(format!(
                "Cannot make a slug from \"{name}\". Pick one with --slug."
            ))
        })?,
    };
    if let Some(problem) = slug_problem(&slug) {
        return Err(Error::Config(problem));
    }
    let session = auth::session()?;
    let client = auth::client()?;
    let created: Value = call(
        &client,
        &session,
        Method::POST,
        "create",
        Some(json!({ "name": name, "slug": slug })),
    )
    .await?;
    // Creating it also makes it the active organization, as in the web app
    let org = Organization {
        name: text(&created, "name").unwrap_or(name),
        slug: text(&created, "slug").unwrap_or(slug),
        tenant: text(&created, "tenant"),
        role: Some("owner".into()),
    };
    if json {
        print_json(&json!({ "organization": organization_json(&org, true) }));
    } else {
        println!(
            "Created {} ({}). It is now the active organization.",
            org.name, org.slug
        );
    }
    Ok(())
}

// ---- join ----

/// Accepts an invitation. `invite` is the id or the whole link an owner copied from the web app.
pub async fn join(invite: String, json: bool) -> Result<(), Error> {
    let id = invitation_id(&invite)?;
    let session = auth::session()?;
    let client = auth::client()?;
    // Looking first says what is being joined, and fails with a clear reason for a wrong or used link
    let found: Value = call(
        &client,
        &session,
        Method::GET,
        &format!("get-invitation?id={id}"),
        None,
    )
    .await?;
    let _: Value = call(
        &client,
        &session,
        Method::POST,
        "accept-invitation",
        Some(json!({ "invitationId": id })),
    )
    .await?;
    let org = Organization {
        name: text(&found, "organizationName").unwrap_or_default(),
        slug: text(&found, "organizationSlug").unwrap_or_default(),
        tenant: None,
        role: text(&found, "role"),
    };
    if json {
        print_json(&json!({ "organization": organization_json(&org, true) }));
    } else {
        let role = org.role.as_deref().unwrap_or("member");
        println!("Joined {} ({}) as {role}.", org.name, org.slug);
    }
    Ok(())
}

// ---- leave ----

pub async fn leave(slug: String, json: bool) -> Result<(), Error> {
    let session = auth::session()?;
    let client = auth::client()?;
    // `leave` wants the organization's id, which whoami doesn't carry. The plugin's list does.
    let mine: Value = call(&client, &session, Method::GET, "list", None).await?;
    let found = mine.as_array().and_then(|all| {
        all.iter()
            .find(|org| text(org, "slug").as_deref() == Some(&slug))
    });
    let Some(found) = found else {
        return Err(Error::Config(format!(
            "You are not in an organization with the slug \"{slug}\". `ember org list` shows yours."
        )));
    };
    let id = text(found, "id").unwrap_or_default();
    let name = text(found, "name").unwrap_or_else(|| slug.clone());
    let _: Value = call(
        &client,
        &session,
        Method::POST,
        "leave",
        Some(json!({ "organizationId": id })),
    )
    .await?;
    if json {
        print_json(&json!({ "left": { "name": name, "slug": slug } }));
    } else {
        println!("Left {name} ({slug}).");
    }
    Ok(())
}

// ---- the web app's organization routes ----

/// One call to `/api/auth/organization/<route>`, answered as JSON.
async fn call(
    client: &Client,
    session: &Session,
    method: Method,
    route: &str,
    body: Option<Value>,
) -> Result<Value, Error> {
    let url = &session.url;
    let mut request = client
        .request(method, format!("{url}/api/auth/organization/{route}"))
        .bearer_auth(&session.token);
    if let Some(body) = body {
        request = request.json(&body);
    }
    let response = request
        .send()
        .await
        .map_err(|error| auth::unreachable(url, &error))?;
    let status = response.status();
    if status == StatusCode::UNAUTHORIZED {
        return Err(auth::not_logged_in());
    }
    if !status.is_success() {
        let refusal: Refusal = response.json().await.unwrap_or_default();
        return Err(Error::Auth(refusal.describe(status)));
    }
    // Leave and accept can answer with `null` or an empty body; only the status matters then
    Ok(response.json().await.unwrap_or(Value::Null))
}

/// Better Auth's error body: `{"code": "...", "message": "..."}`.
#[derive(Deserialize, Default)]
struct Refusal {
    code: Option<String>,
    message: Option<String>,
}

impl Refusal {
    fn describe(&self, status: StatusCode) -> String {
        if status == StatusCode::TOO_MANY_REQUESTS {
            return "Too many attempts. Wait a minute and try again.".into();
        }
        // The codes the web app words for people (auth-errors.ts)
        // Better Auth sends some refusals without a code, only this text
        let not_found = self.message.as_deref() == Some("Invitation not found!");
        let known = match self.code.as_deref() {
            _ if not_found => Some("This invite was revoked, has expired, or was already used."),
            Some("ORGANIZATION_ALREADY_EXISTS" | "ORGANIZATION_SLUG_ALREADY_TAKEN") => {
                Some("That slug is taken. Pick another.")
            }
            Some("INVITATION_NOT_FOUND") => {
                Some("This invite was revoked, has expired, or was already used.")
            }
            Some("YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION") => Some(
                "This invite is for a different email address than the one you are logged in as.",
            ),
            _ => None,
        };
        if let Some(known) = known {
            return known.into();
        }
        match self
            .message
            .as_deref()
            .map(printable)
            .filter(|m| !m.is_empty())
        {
            Some(message) => message,
            None => format!("The web app answered HTTP {}.", status.as_u16()),
        }
    }
}

// ---- small helpers ----

fn text(value: &Value, key: &str) -> Option<String> {
    value.get(key)?.as_str().map(str::to_string)
}

fn organization_json(org: &Organization, active: bool) -> Value {
    json!({
        "name": org.name,
        "slug": org.slug,
        "tenant": org.tenant,
        "role": org.role,
        "active": active,
    })
}

fn print_json(value: &Value) {
    println!(
        "{}",
        serde_json::to_string_pretty(value).unwrap_or_default()
    );
}

/// Server text with control characters dropped, so it can't mess with the terminal.
fn printable(text: &str) -> String {
    text.chars().filter(|c| !c.is_control()).take(200).collect()
}

fn print_table<const N: usize>(header: [&str; N], rows: &[[String; N]]) {
    let mut widths = header.map(str::len);
    for row in rows {
        for (width, cell) in widths.iter_mut().zip(row) {
            *width = (*width).max(cell.chars().count());
        }
    }
    let line = |cells: &[&str; N]| {
        let padded: Vec<String> = cells
            .iter()
            .zip(&widths)
            .map(|(cell, width)| format!("{cell:<width$}"))
            .collect();
        println!("{}", padded.join("  ").trim_end());
    };
    line(&header);
    for row in rows {
        line(&row.each_ref().map(String::as_str));
    }
}

/// "Kestrel Labs!" becomes "kestrel-labs", as in the web app's create form (tenant.ts), except
/// that letters outside a-z (accents too) count as separators. `None` if nothing is left.
fn slug_from_name(name: &str) -> Option<String> {
    let mut slug = String::new();
    for c in name.chars().flat_map(char::to_lowercase) {
        if c.is_ascii_alphanumeric() {
            slug.push(c);
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    slug.truncate(SLUG_MAX_LENGTH);
    let slug = slug.trim_end_matches('-');
    (!slug.is_empty()).then(|| slug.to_string())
}

/// Why `slug` can't be a tenant id, in the web app's words, or `None` if it can.
fn slug_problem(slug: &str) -> Option<String> {
    if slug.is_empty() {
        return Some("Pick a slug.".into());
    }
    if slug.len() > SLUG_MAX_LENGTH {
        return Some(format!(
            "Use at most {SLUG_MAX_LENGTH} characters for the slug."
        ));
    }
    let valid = slug.starts_with(|c: char| c.is_ascii_lowercase() || c.is_ascii_digit())
        && slug
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    (!valid).then(|| {
        "A slug uses lowercase letters, digits and hyphens, and starts with a letter or digit."
            .into()
    })
}

/// The invitation id from what the user pasted: the id itself, or a link ending `/invite/<id>`.
fn invitation_id(invite: &str) -> Result<String, Error> {
    let path = invite.trim().split(['?', '#']).next().unwrap_or_default();
    let mut segments = path.trim_end_matches('/').rsplit('/');
    let id = segments.next().unwrap_or_default();
    // A link has to be an invite link; a bare id has no slash at all
    let is_link = path.contains('/');
    let link_ok = !is_link || segments.next() == Some("invite");
    let valid = link_ok
        && !id.is_empty()
        && id.len() <= 100
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    if valid {
        Ok(id.to_string())
    } else {
        Err(Error::Config(
            "That is not an invite. Pass the invite link or its id, as copied from the web app."
                .into(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_follows_the_name() {
        assert_eq!(
            slug_from_name("Kestrel Labs!").as_deref(),
            Some("kestrel-labs")
        );
        assert_eq!(
            slug_from_name("  --Photon  2--  ").as_deref(),
            Some("photon-2")
        );
        assert_eq!(slug_from_name("!!!"), None);
        assert_eq!(
            slug_from_name(&"a".repeat(80)).unwrap().len(),
            SLUG_MAX_LENGTH
        );
    }

    #[test]
    fn slug_rules_match_the_web_app() {
        assert_eq!(slug_problem("kestrel-labs"), None);
        assert_eq!(slug_problem("9lives"), None);
        assert!(slug_problem("").is_some());
        assert!(slug_problem("-lead").is_some());
        assert!(slug_problem("Upper").is_some());
        assert!(slug_problem("a_b").is_some());
        assert!(slug_problem(&"a".repeat(64)).is_some());
    }

    #[test]
    fn invite_is_a_link_or_an_id() {
        let id = |text: &str| invitation_id(text).unwrap();
        assert_eq!(id("abc123XYZ"), "abc123XYZ");
        assert_eq!(id("https://ember.example/invite/abc123XYZ"), "abc123XYZ");
        assert_eq!(
            id("https://ember.example/invite/abc123XYZ/?x=1#top"),
            "abc123XYZ"
        );
        assert!(invitation_id("").is_err());
        assert!(invitation_id("https://ember.example/invite/").is_err());
        assert!(invitation_id("not an id").is_err());
        assert!(invitation_id("https://ember.example/organizations/abc").is_err());
    }
}
