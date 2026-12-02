import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { SourcesForm } from "../../../components/source-picker.tsx";
import { SignOutButton } from "../../../components/nav.tsx";
import { getAuth } from "../../../lib/auth.ts";
import { listConnections, type Connection } from "../../../lib/connections.ts";
import { githubAppConfig, GITHUB_WEB } from "../../../lib/github-connect.ts";
import { gitlabConnectConfig } from "../../../lib/gitlab-connect.ts";
import { canConnectSources, canInvite, invitationsOf, isEmberAdmin } from "../../../lib/organizations.ts";
import { SOURCE_LABEL } from "../../../lib/workspace/graph.ts";
import { jira } from "../../connect/jira/flow.ts";
import { ingestionPool, keyRing } from "../../connect/server.ts";
import { slack } from "../../connect/slack/flow.ts";
import type { SourceId } from "../../../lib/sources.ts";
import { requireOrganization } from "../../../lib/session.ts";
import { DisconnectForm } from "./connection-forms.tsx";
import { PasswordForm, PreviewDataForm, ProfileForm } from "./forms.tsx";
import { InvitationList, InviteForm, TenantLinkForm } from "./organization-forms.tsx";
import styles from "./settings.module.css";

export const metadata: Metadata = { title: "Settings" };

const DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * What the connect routes and pickers report back, as `?<source>=<key>`.
 * `{account}` is what ACCOUNT makes of `?account=`. Keys outside SUCCESS are errors.
 */
const NOTICES: Record<"github" | "jira" | "slack", Record<string, string>> = {
  github: {
    connected: "Connected {account}. Deliveries GitHub already sent for it are on their way to the graph.",
    requested:
      "GitHub sent your install request to an owner of that organization. Once they approve it, come back and use Connect an existing installation.",
    installed:
      "The App was installed from GitHub's own page, so Ember can't tell which organization it is for. Use Connect an existing installation to pick it.",
    expired: "That GitHub sign-in expired, or started in another browser. Start again.",
    cancelled: "GitHub sign-in was cancelled.",
    "not-yours": "GitHub doesn't list that installation for your account, so it wasn't connected.",
    "other-tenant": "{account} is connected to another Ember organization. An account can't move between organizations.",
    unavailable: "Connecting GitHub isn't set up on this server.",
    none: "No installation was selected, so nothing was connected.",
    error: "GitHub didn't answer as expected. Try again.",
  },
  jira: {
    connected: "Connected {account}. Jira now sends changes to the projects you ticked. Earlier issues arrive with the backfill.",
    expired: "That Jira consent expired, or started in another browser. Start again.",
    cancelled: "Jira consent was cancelled.",
    scopes: "Atlassian granted Ember fewer permissions than it needs. Ask an Ember operator to check the app's scopes.",
    "no-sites": "The Atlassian account you consented with can't use any Jira site.",
    "other-tenant": "{account} is connected to another Ember organization. A site can't move between organizations.",
    limit:
      "Jira refused another webhook for {account}: it allows 5 per app for each Jira user. Consent as another user, or disconnect an earlier connection first.",
    unavailable: "Connecting Jira isn't set up on this server.",
    error: "Jira didn't answer as expected, so {account} wasn't connected. Try again.",
  },
  slack: {
    connected:
      "Connected {account}. Ember reads the channels its bot is invited to: add it with /invite @Ember in each one. Earlier messages arrive with the backfill.",
    reconnected: "Reconnected {account} with a new bot token.",
    expired: "That Slack install expired, or started in another browser. Start again.",
    cancelled: "The Slack install was cancelled.",
    scopes: "Slack granted Ember fewer permissions than it needs. Ask an Ember operator to check the Slack app's bot scopes.",
    enterprise: "That was an install across a whole Enterprise Grid organization, which Ember doesn't support. Install it into one workspace instead.",
    "other-tenant": "That workspace is connected to another Ember organization. A workspace can't move between organizations.",
    unavailable: "Connecting Slack isn't set up on this server.",
    error: "Slack didn't answer as expected, so the workspace wasn't connected. Try again.",
  },
};
const FORBIDDEN = "Only owners and admins of this organization can connect sources.";
const SUCCESS = new Set(["connected", "reconnected", "requested", "installed"]);

/** The account a notice names. The URL is the browser's, so only what can be an account's name gets on the page. */
const ACCOUNT: Record<keyof typeof NOTICES, (account: string, connections: Connection[]) => string | null | undefined> = {
  // GitHub logins, comma-separated
  github: (account) => (account.split(", ").every((login) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)) ? account : null),
  // A host name
  jira: (account) => (/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(account) ? account : null),
  // A team id: the workspace's name comes from this tenant's own connections
  slack: (account, connections) => connections.find((c) => c.source === "slack" && c.accountId === account)?.label,
};
const UNNAMED = { github: "the account", jira: "the site", slack: "the workspace" };

function connectNotice(params: SettingsParams, connections: Connection[]): Notice | null {
  for (const source of ["github", "jira", "slack"] as const) {
    const key = params[source];
    const text = typeof key !== "string" ? undefined : key === "forbidden" ? FORBIDDEN : NOTICES[source][key];
    if (!text) continue;
    const account = typeof params.account === "string" ? ACCOUNT[source](params.account, connections) : null;
    return { error: !SUCCESS.has(key as string), text: text.replace("{account}", account ?? UNNAMED[source]) };
  }
  return null;
}

const SOURCE_NAMES: Record<string, string> = SOURCE_LABEL;

function sourceName(source: string): string {
  return SOURCE_NAMES[source] ?? source;
}

/** The connection's name in the list: its label, or what the account id says. */
function connectionName(c: Connection): string {
  return c.label ?? (c.source === "github" ? `Installation ${c.accountId}` : c.accountId);
}

/** What the Disconnect action reports back (connection-actions.ts, `?disconnect=`). */
const DISCONNECT_NOTICES: Record<string, string> = {
  forbidden: "Only owners and admins of this organization can disconnect sources.",
  "not-found": "That connection isn't part of this organization.",
  unavailable: "Disconnecting isn't set up on this server.",
  error: "That request was incomplete. Try again.",
};

interface Notice {
  error: boolean;
  text: string;
  /** Where to finish on the source's side, when Ember can't remove its hook itself. */
  link?: { href: string; text: string };
}

/** What a disconnect did, after "Ember stopped ingesting it", by source and what became of its hook. */
function disconnected(c: Connection, hook: unknown): string {
  switch (hook === "deleted" || hook === "failed" ? `${c.source} ${hook}` : c.source) {
    case "jira deleted":
      return ", deleted its Jira webhook, and deleted its tokens. The Jira user who consented can also remove Ember from their Atlassian account's connected apps.";
    case "jira failed":
      return " and deleted its tokens, but couldn't delete its Jira webhook. The webhook stops on its own within 30 days. Until then, Ember stores what it sends without assigning it to an organization.";
    case "slack deleted":
      return ", uninstalled its Slack app from the workspace, and deleted its bot token.";
    case "slack failed":
      return " and deleted its bot token, but couldn't uninstall its Slack app. Until a workspace admin removes Ember under Settings & administration, Manage apps, Slack keeps sending events, which Ember stores without assigning them to an organization.";
  }
  if (c.source === "gitlab")
    return " and deleted its access token and webhook signing tokens. Remove Ember's webhook from the group or its projects in GitLab: until then Ember refuses what it sends, and GitLab turns the webhook off after 40 refusals.";
  if (c.source === "github")
    return `. The ember-ingest App is still installed, so GitHub keeps sending events. Ember stores them without assigning them to an organization. To stop them, uninstall the App: choose ${connectionName(c)}, then Uninstall.`;
  return ` and deleted its stored credentials. If ${sourceName(c.source)} still has a webhook pointing at Ember, remove it there.`;
}

/**
 * The notice after a disconnect. The account is looked up among this
 * tenant's own connections, so the URL can't put other text on the page.
 */
function disconnectNotice(params: SettingsParams, connections: Connection[], githubSlug: string): Notice | null {
  const key = typeof params.disconnect === "string" ? params.disconnect : undefined;
  if (!key) return null;
  if (key !== "done") return DISCONNECT_NOTICES[key] ? { error: true, text: DISCONNECT_NOTICES[key] } : null;
  const c = connections.find((x) => x.source === params.source && x.accountId === params.account);
  if (!c?.disconnectedAt) return null;
  return {
    error: false,
    text: `Disconnected ${connectionName(c)}. Ember stopped ingesting it${disconnected(c, params.hook)}`,
    link: c.source === "github" ? { href: `${GITHUB_WEB}/apps/${githubSlug}/installations/new`, text: "Uninstall on GitHub" } : undefined,
  };
}

/** Who connected it: a member's name, or who it was when they've left. */
function connectedByName(c: Connection, names: Map<string, string>): string {
  if (c.connectedBy === null) return "an Ember operator";
  return names.get(c.connectedBy) ?? "a former member";
}

type SettingsParams = {
  github?: string | string[];
  jira?: string | string[];
  slack?: string | string[];
  /** After a Jira or Slack disconnect: whether its webhook (Jira) or the app (Slack) was `deleted`, `failed` to be, or there was `none`. */
  hook?: string | string[];
  account?: string | string[];
  disconnect?: string | string[];
  source?: string | string[];
};

/** One source's connect button, or what the server is missing for it (null: the ingestion database). */
function ConnectRow(props: { source: SourceId; ready: boolean; needs: string | null; hint: string; children?: ReactNode }) {
  const name = SOURCE_LABEL[props.source];
  if (!props.ready) {
    return (
      <div className={styles.connectActions}>
        <span className="field-hint">
          Connecting {name} needs {props.needs ?? "the Postgres database ingestion uses"}.
        </span>
      </div>
    );
  }
  return (
    <div className={styles.connectActions}>
      <span className="field-hint">{props.hint}</span>
      {props.children}
      <a className="btn btn-primary" href={`/connect/${props.source}`}>
        Connect {name}
      </a>
    </div>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SettingsParams>;
}) {
  const user = await requireOrganization("/settings");
  const org = user.organization;
  const auth = getAuth();
  const requestHeaders = await headers();
  // A personal workspace has one member and keeps its own tenant (EMBER-165)
  const inviter = canInvite(org.role) && !org.personal;
  const pool = ingestionPool();
  const [{ members }, invitations, connections] = await Promise.all([
    auth.api.listMembers({ query: { organizationId: org.id }, headers: requestHeaders }),
    inviter ? invitationsOf(auth, org.id, requestHeaders) : Promise.resolve([]),
    pool ? listConnections(pool, org.tenant) : Promise.resolve([] as Connection[]),
  ]);
  const params = await searchParams;
  const githubApp = githubAppConfig();
  const notice = connectNotice(params, connections) ?? disconnectNotice(params, connections, githubApp?.slug ?? "ember-ingest");
  const canConnect = canConnectSources(org.role);
  const gitlabReady = pool !== null && gitlabConnectConfig() !== null && keyRing("api") !== null && keyRing("webhook") !== null;
  const memberNames = new Map(members.map((m) => [m.user.id, m.user.name]));
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Settings</h1>
      </header>

      <section className={styles.section} aria-labelledby="profile">
        <div className={styles.aside}>
          <h2 id="profile">Profile</h2>
        </div>
        <ProfileForm name={user.name} email={user.email} memberSince={DATE.format(user.createdAt)} />
      </section>

      <section id="organization" className={styles.section} aria-labelledby="organization-title">
        <div className={styles.aside}>
          <h2 id="organization-title">Organization</h2>
        </div>
        <dl className={styles.facts}>
          <div>
            <dt>Name</dt>
            <dd>{org.name}</dd>
          </div>
          <div>
            <dt>Slug</dt>
            <dd>
              <code>{org.slug}</code>
            </dd>
          </div>
          <div>
            <dt>Tenant</dt>
            <dd>
              <code>{org.tenant}</code>
            </dd>
          </div>
          <div>
            <dt>Your role</dt>
            <dd>{org.role}</dd>
          </div>
        </dl>
      </section>

      <section id="connections" className={styles.section} aria-labelledby="connections-title">
        <div className={styles.aside}>
          <h2 id="connections-title">Connections</h2>
        </div>
        {notice && (
          <p className={`alert ${notice.error ? "alert-error" : ""} ${styles.notice}`} role={notice.error ? "alert" : "status"}>
            {notice.text}
            {notice.link && (
              <>
                {" "}
                <a href={notice.link.href} target="_blank" rel="noreferrer">
                  {notice.link.text}
                </a>
              </>
            )}
          </p>
        )}
        {connections.length > 0 ? (
          <ul className={styles.list} role="list">
            {connections.map((c) => (
              <li key={`${c.source}:${c.accountId}`} className={styles.listRow}>
                <div className={styles.listText}>
                  <b>{connectionName(c)}</b>
                  <span>
                    {sourceName(c.source)}
                    {c.source === "github" ? ` · installation ${c.accountId}` : c.label && c.label !== c.accountId ? ` · ${c.accountId}` : ""} · connected{" "}
                    {SHORT_DATE.format(c.addedAt)} by {connectedByName(c, memberNames)}
                    {c.disconnectedAt && ` · disconnected ${SHORT_DATE.format(c.disconnectedAt)}`}
                  </span>
                </div>
                <div className={styles.listActions}>
                  {c.disconnectedAt ? <span className="badge badge-danger">disconnected</span> : <span className="badge">connected</span>}
                  {canConnect && !c.disconnectedAt && c.source === "gitlab" && gitlabReady && (
                    <a className="btn btn-ghost btn-sm" href={`/connect/gitlab?account=${encodeURIComponent(c.accountId)}`}>
                      Add a webhook
                    </a>
                  )}
                  {canConnect && !c.disconnectedAt && (
                    <DisconnectForm organizationId={org.id} source={c.source} accountId={c.accountId} name={connectionName(c)} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>No source is connected to {org.name}.</p>
        )}
        {!canConnect ? (
          <div className={styles.connectActions}>
            <span className="field-hint">Owners and admins connect and disconnect sources.</span>
          </div>
        ) : (
          <>
            <ConnectRow
              source="github"
              ready={pool !== null && githubApp !== null}
              needs={pool && "the App's client ID and secret (GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET)"}
              hint="Installs the ember-ingest GitHub App on the repositories you choose."
            >
              <a className="btn btn-secondary" href="/connect/github?existing=1">
                Connect an existing GitHub installation
              </a>
            </ConnectRow>
            <ConnectRow
              source="jira"
              ready={pool !== null && jira.config() !== null}
              needs={
                pool &&
                "the Atlassian app's client ID and secret, intake's address and the api key ring (JIRA_OAUTH_CLIENT_ID, JIRA_OAUTH_CLIENT_SECRET, JIRA_WEBHOOK_URL, SOURCE_CREDENTIALS_API_KEYS)"
              }
              hint="Ember reads Jira as the person who consents, and stops if they lose access. Consent as a Jira user kept for integrations, who can see the projects you want, rather than as yourself."
            />
            <ConnectRow
              source="slack"
              ready={pool !== null && slack.config() !== null}
              needs={pool && "the Slack app's client ID and secret and the api key ring (SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, SOURCE_CREDENTIALS_API_KEYS)"}
              hint="Installs the Ember app into a Slack workspace you can add apps to. It reads only the channels you invite it to, and never DMs."
            />
            <ConnectRow
              source="gitlab"
              ready={gitlabReady}
              needs={pool && "intake's address and both key rings (GITLAB_WEBHOOK_URL, SOURCE_CREDENTIALS_API_KEYS, SOURCE_CREDENTIALS_WEBHOOK_KEYS)"}
              hint="Connects a top-level group on GitLab.com or a self-managed instance with a read_api token, then the webhooks you add to it."
            />
          </>
        )}
      </section>

      <section className={styles.section} aria-labelledby="members">
        <div className={styles.aside}>
          <h2 id="members">Members</h2>
        </div>
        <ul className={styles.list} role="list">
          {members.map((member) => (
            <li key={member.id} className={styles.listRow}>
              <div className={styles.listText}>
                <b>{member.user.name}</b>
                <span>{member.user.email}</span>
              </div>
              <span className="badge">{member.role}</span>
            </li>
          ))}
        </ul>
      </section>

      {inviter && (
        <section className={styles.section} aria-labelledby="invite">
          <div className={styles.aside}>
            <h2 id="invite">Invite people</h2>
          </div>
          <InviteForm organizationId={org.id} />
          <InvitationList
            invitations={invitations.map((i) => ({ id: i.id, email: i.email, role: i.role, expires: SHORT_DATE.format(i.expiresAt) }))}
          />
        </section>
      )}

      {isEmberAdmin(user.email) && !org.personal && (
        <section className={styles.section} aria-labelledby="tenant">
          <div className={styles.aside}>
            <h2 id="tenant">Linked tenant</h2>
          </div>
          <TenantLinkForm organizationId={org.id} tenant={org.tenant} />
        </section>
      )}

      <section className={styles.section} aria-labelledby="sources">
        <div className={styles.aside}>
          <h2 id="sources">Sources</h2>
        </div>
        <div className={styles.sources}>
          <SourcesForm initial={user.sources} mode="settings" />
        </div>
      </section>

      <section id="preview-data" className={styles.section} aria-labelledby="preview">
        <div className={styles.aside}>
          <h2 id="preview">Preview data</h2>
        </div>
        <PreviewDataForm />
      </section>

      <section className={styles.section} aria-labelledby="security">
        <div className={styles.aside}>
          <h2 id="security">Password</h2>
        </div>
        <PasswordForm />
      </section>

      <section className={styles.section} aria-labelledby="session">
        <div className={styles.aside}>
          <h2 id="session">Session</h2>
        </div>
        <div className={styles.inline}>
          <SignOutButton className="btn btn-secondary" />
        </div>
      </section>
    </div>
  );
}
