//! `ember`, the Ember command-line interface (epic EMBER-11).

mod auth;
mod connect;
mod db;
mod init;
mod org;
mod status;
mod tui;

use std::fmt;
use std::io::IsTerminal;
use std::process::ExitCode;

use clap::{CommandFactory, Parser, Subcommand};

/// The Ember command-line interface.
#[derive(Parser)]
#[command(
    name = "ember",
    version,
    about,
    after_help = "Run `ember` with no command in a terminal to open the terminal UI."
)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
    /// Show what ingestion data is in Postgres: records per source and the newest of each
    Status,
    /// Sign in to the Ember web app, and check or end that sign-in
    Auth {
        #[command(subcommand)]
        command: AuthCommand,
    },
    /// Point this project's coding agents at Ember: add an Ember section to AGENTS.md, and make
    /// CLAUDE.md import AGENTS.md
    Init {
        /// Show what would change, and write nothing
        #[arg(long)]
        dry_run: bool,
    },
    /// Create, join, leave and list your organizations
    Org {
        #[command(subcommand)]
        command: OrgCommand,
    },
    /// Connect the organization you are signed in to to a source
    Connect {
        #[command(subcommand)]
        command: ConnectCommand,
    },
}

#[derive(Subcommand)]
enum ConnectCommand {
    /// Install the GitHub App for your organization, through the browser
    Github {
        /// Only print the link; don't open a browser
        #[arg(long)]
        no_browser: bool,
        /// Give up after this many seconds without a connection
        #[arg(long, value_name = "SECONDS", default_value_t = connect::DEFAULT_WAIT_SECONDS)]
        wait: u64,
        /// Milliseconds between two checks with the web app
        #[arg(long, hide = true, default_value_t = connect::DEFAULT_POLL_MS)]
        poll_ms: u64,
    },
}

#[derive(Subcommand)]
enum OrgCommand {
    /// List the organizations you are in
    List {
        /// Print JSON, for scripts and agents
        #[arg(long)]
        json: bool,
    },
    /// Create an organization and make it the active one
    Create {
        /// The organization's name, such as "Kestrel Labs"
        name: String,
        /// The tenant id its data is filed under; it can't change later [default: made from the name]
        #[arg(long)]
        slug: Option<String>,
        /// Print JSON, for scripts and agents
        #[arg(long)]
        json: bool,
    },
    /// Join an organization from an invite
    Join {
        /// The invite link an owner copied from the web app, or its id
        invite: String,
        /// Print JSON, for scripts and agents
        #[arg(long)]
        json: bool,
    },
    /// Leave an organization
    Leave {
        /// The slug shown by `ember org list`
        slug: String,
        /// Print JSON, for scripts and agents
        #[arg(long)]
        json: bool,
    },
}

#[derive(Subcommand)]
enum AuthCommand {
    /// Sign in through the browser
    Login {
        /// The web app's address [env: EMBER_URL] [default: http://localhost:3000]
        #[arg(long)]
        url: Option<String>,
        /// Only print the code and address; don't open a browser
        #[arg(long)]
        no_browser: bool,
    },
    /// Show who you are logged in as
    Status,
    /// Sign out and delete the stored token
    Logout,
}

/// A failure, worded for the person at the terminal.
#[derive(Debug)]
pub enum Error {
    /// Setup the user has to fix, such as DATABASE_URL. Exits 2, like intake and the enrich workers.
    Config(String),
    /// Postgres could not be reached or queried. Exits 1.
    Database(String),
    /// Signing in failed, or the web app could not be reached or did not accept the token. Exits 1.
    Auth(String),
    /// The terminal UI could not take over the terminal. Exits 1.
    Terminal(String),
    /// `ember init` could not read or write one of the project's files. Exits 1.
    Files(String),
}

impl Error {
    fn exit_code(&self) -> ExitCode {
        match self {
            Error::Config(_) => ExitCode::from(2),
            Error::Database(_) | Error::Auth(_) | Error::Terminal(_) | Error::Files(_) => {
                ExitCode::from(1)
            }
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Config(message)
            | Error::Database(message)
            | Error::Auth(message)
            | Error::Terminal(message)
            | Error::Files(message) => f.write_str(message),
        }
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let cli = Cli::parse();
    let result = match cli.command {
        // The UI needs a keyboard and a screen. Piped or in a script, print the help instead,
        // the way `ember` with no command always did.
        None if std::io::stdin().is_terminal() && std::io::stdout().is_terminal() => {
            tui::run().await
        }
        None => {
            eprint!("{}", Cli::command().render_help());
            return ExitCode::from(2);
        }
        Some(Command::Status) => status::run().await,
        Some(Command::Auth { command }) => match command {
            AuthCommand::Login { url, no_browser } => auth::login(url, no_browser).await,
            AuthCommand::Status => auth::status().await,
            AuthCommand::Logout => auth::logout().await,
        },
        Some(Command::Init { dry_run }) => init::run(dry_run).await,
        Some(Command::Connect { command }) => match command {
            ConnectCommand::Github {
                no_browser,
                wait,
                poll_ms,
            } => connect::github(no_browser, wait, poll_ms).await,
        },
        Some(Command::Org { command }) => match command {
            OrgCommand::List { json } => org::list(json).await,
            OrgCommand::Create { name, slug, json } => org::create(name, slug, json).await,
            OrgCommand::Join { invite, json } => org::join(invite, json).await,
            OrgCommand::Leave { slug, json } => org::leave(slug, json).await,
        },
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            error.exit_code()
        }
    }
}
