"use server";

// Disconnect (EMBER-147, ADR 0010): an owner or admin stops ingesting one of
// the organization's connected accounts. Stored data isn't deleted yet (EMBER-153). The tenant
// comes from the caller's membership, never from the form, so a forged form
// can only name an account of their own organization.

import { headers } from "next/headers";
import { disconnectAccount, listConnections } from "../../../lib/connections.ts";
import { AtlassianClient, removeWebhooks } from "../../../lib/jira-connect.ts";
import { SlackClient, uninstallWorkspace } from "../../../lib/slack-connect.ts";
import { jira } from "../../connect/jira/flow.ts";
import { backToSettings, connector, ingestionPool } from "../../connect/server.ts";
import { slack } from "../../connect/slack/flow.ts";

export async function disconnectConnection(formData: FormData) {
  const organizationId = formData.get("organizationId");
  const source = formData.get("source");
  const accountId = formData.get("accountId");
  // A server action is a public endpoint: check what the browser sent.
  if (typeof organizationId !== "string" || typeof source !== "string" || typeof accountId !== "string" || !organizationId || !source || !accountId) {
    backToSettings({ disconnect: "error" });
  }
  const who = await connector(await headers(), organizationId);
  if (!who.ok) backToSettings({ disconnect: "forbidden" });
  const pool = ingestionPool();
  if (!pool) backToSettings({ disconnect: "unavailable" });

  const tenant = who.value.membership.tenant;

  // Remove the source's own hook while its credential still exists (ADR 0010, Disconnect step 3).
  // Jira deletes its dynamic webhooks (EMBER-131); Slack uninstalls the app with apps.uninstall
  // (EMBER-148). GitHub's needs the App's private key, which the web app doesn't hold, so Settings
  // sends the owner to GitHub to uninstall.
  let hook: "deleted" | "failed" | "none" = "none";
  if (source === "jira" || source === "slack") {
    const ours = (await listConnections(pool, tenant, source)).some((c) => c.accountId === accountId && c.disconnectedAt === null);
    if (ours && source === "jira") {
      const config = jira.config();
      hook = config ? await removeWebhooks(pool, config.ring, new AtlassianClient(config), accountId) : "failed";
    } else if (ours) {
      const config = slack.config();
      hook = config ? await uninstallWorkspace(pool, config.ring, new SlackClient(config), accountId) : "failed";
    }
  }

  const result = await disconnectAccount(pool, { source, accountId, tenant });
  if (!result.ok) backToSettings({ disconnect: "not-found" });
  console.log(`[connect] ${who.value.userId} disconnected ${source} ${accountId} from ${tenant} (source hook: ${hook})`);
  backToSettings({ disconnect: "done", source, account: accountId, ...(source === "jira" || source === "slack" ? { hook } : {}) });
}
