// Where an organization stands with GitHub, for `ember connect github` (EMBER-162).
// The CLI sends its token as `Authorization: Bearer <token>`, as for /api/whoami,
// and gets the active organization's connections and the link to open to
// install the App for it. The install itself runs in the browser, at
// /connect/github, where GitHub proves the installation is the person's own.

import { type NextRequest } from "next/server";
import { activeOrganizationId, getAuth } from "../../../../lib/auth.ts";
import { githubConnectStatus } from "../../../../lib/cli-connect.ts";
import { listConnections } from "../../../../lib/connections.ts";
import { githubAppConfig } from "../../../../lib/github-connect.ts";
import { activeMembership, listMemberships, type OrgAdapter } from "../../../../lib/organizations.ts";
import { appOrigin, ingestionPool } from "../../../connect/server.ts";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const headers = { "cache-control": "no-store" };
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json(
      { error: "unauthorized", error_description: "Missing, invalid or expired token. Run `ember auth login`." },
      { status: 401, headers },
    );
  }
  const { adapter } = await auth.$context;
  const memberships = await listMemberships(adapter as unknown as OrgAdapter, session.user.id);
  const membership = activeMembership(memberships, activeOrganizationId(session.session));
  if (!membership) return Response.json({ error: "no_organization" }, { status: 404, headers });

  const pool = ingestionPool();
  const connections = pool ? await listConnections(pool, membership.tenant, "github") : [];
  const available = pool !== null && githubAppConfig() !== null;
  return Response.json(githubConnectStatus({ membership, connections, available, origin: appOrigin(request) }), { headers });
}
