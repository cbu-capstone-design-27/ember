// Connect Jira (EMBER-131, ADR 0010): an owner consents to Ember's 3LO app.
// The code becomes a token pair, and accessible-resources lists the Jira
// sites it covers: only sites the consenting user can use, which is the proof
// of ownership. The tokens wait server side, sealed, while the owner picks a
// site and its projects (../../(app)/connect/jira/pick).

import { getAuth } from "../../../lib/auth.ts";
import { heldAccounts } from "../../../lib/connections.ts";
import {
  AtlassianClient,
  authorizeUrl,
  jiraAppConfig,
  PICK_TTL_SECONDS,
  savePending,
  SCOPES,
  trip,
  type JiraAppConfig,
  type PendingSite,
  type VerificationStore,
} from "../../../lib/jira-connect.ts";
import type { ConnectState } from "../../../lib/signed-cookies.ts";
import type { KeyRing } from "../../../lib/source-credentials.ts";
import type { ConnectFlow } from "../flow.ts";
import { withApiRing } from "../server.ts";

/** Where a consent waits for the picker: Better Auth's verification table. */
export async function verificationStore(): Promise<VerificationStore> {
  return (await getAuth().$context).internalAdapter as unknown as VerificationStore;
}

export const jira: ConnectFlow<JiraAppConfig & { ring: KeyRing }, ConnectState> = {
  source: "jira",
  name: "Jira",
  trip,
  config: () => withApiRing(jiraAppConfig()),
  start: (config, state, callbackUrl) => ({ url: authorizeUrl(config, state, callbackUrl) }),
  async finish({ code, callbackUrl, config, pool, userId, membership, done, pick }) {
    const client = new AtlassianClient(config);
    const tokens = await client.exchangeCode(code, callbackUrl);
    const granted = new Set(tokens.scope.split(" "));
    // Atlassian may grant less than asked when the app's console scopes don't match SCOPES
    if (SCOPES.some((scope) => scope !== "offline_access" && !granted.has(scope))) return done("scopes");

    const found = await client.sites(tokens.accessToken);
    if (found.length === 0) return done("no-sites");
    const held = await heldAccounts(pool, "jira", found.map((s) => ({ accountId: s.host, externalId: s.cloudId })));
    const sites: PendingSite[] = [];
    for (const site of found) {
      const blocked = (reason: string) => sites.push({ ...site, projects: [], more: false, blocked: reason });
      const holder = held.get(site.host);
      if (holder && holder.tenant !== membership.tenant) {
        blocked("Connected to another Ember organization.");
        continue;
      }
      try {
        const { projects, more } = await client.projects(tokens.accessToken, site.cloudId);
        sites.push({ ...site, projects, more, blocked: projects.length === 0 ? "You can't see any project on this site." : null });
      } catch (error) {
        console.warn(`[connect] Jira projects of ${site.host} for organization ${membership.id}: ${(error as Error).message}`);
        blocked("Jira didn't list this site's projects. Try again.");
      }
    }
    // Only shown on the picker and kept with the credential, so a failure here doesn't stop the connect
    const atlassian = await client.myself(tokens.accessToken, found[0].cloudId).catch(() => ({ accountId: "", displayName: "" }));
    const pendingId = await savePending(await verificationStore(), config.ring, { organizationId: membership.id, userId, tokens, atlassian, sites });
    return pick({ pendingId }, PICK_TTL_SECONDS);
  },
};
