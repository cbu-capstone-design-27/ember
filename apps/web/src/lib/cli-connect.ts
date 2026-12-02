// What `ember connect github` needs from the web app (EMBER-162): whether the
// signed-in user's active organization has GitHub connected, whether they may
// connect it, and the link that starts the install for that organization.
// The browser then runs the same flow as Settings (ADR 0010, /connect/github),
// so GitHub still proves the installation is the person's own. Plain
// functions: the route (app/api/connect/github/route.ts) does the reading.

import { canConnectSources, type Membership } from "./organizations.ts";
import type { Connection } from "./connections.ts";

export interface GitHubConnectStatus {
  organization: { id: string; name: string; slug: string; tenant: string };
  /** The user's role in it: owner, admin or member. */
  role: string;
  /** Only owners and admins connect sources. */
  canConnect: boolean;
  /** False while the web app has no GitHub App client or no ingestion database. */
  available: boolean;
  /** The organization's GitHub connections that are still live, oldest first. */
  connections: { accountId: string; label: string | null; connectedAt: string }[];
  /** Open this in a browser signed in to the web app. Null unless the user can connect and it is available. */
  connectUrl: string | null;
}

/** The link that sends `organizationId`'s owner to GitHub, as the Connect button in Settings does. */
export function githubConnectUrl(origin: string, organizationId: string): string {
  return `${origin}/connect/github?organization=${encodeURIComponent(organizationId)}`;
}

export function githubConnectStatus({
  membership,
  connections,
  available,
  origin,
}: {
  membership: Membership;
  connections: Connection[];
  available: boolean;
  origin: string;
}): GitHubConnectStatus {
  const canConnect = canConnectSources(membership.role);
  return {
    organization: { id: membership.id, name: membership.name, slug: membership.slug, tenant: membership.tenant },
    role: membership.role,
    canConnect,
    available,
    connections: connections
      .filter((c) => c.source === "github" && c.disconnectedAt === null)
      .map((c) => ({ accountId: c.accountId, label: c.label, connectedAt: c.addedAt.toISOString() })),
    connectUrl: canConnect && available ? githubConnectUrl(origin, membership.id) : null,
  };
}
