"use server";

// Connect Jira, step 4 (EMBER-131, ADR 0010): connect the site the owner
// picked, with the projects they ticked. Only a site and projects the
// callback found for this consent are accepted: the browser sends ids, and
// the pending consent, sealed server side, is what they are checked against.

import { redirect } from "next/navigation";
import { after } from "next/server";
import { handOffAgainLater } from "../../../../../lib/connections.ts";
import { AtlassianClient, AtlassianError, connectSite, deletePending, loadPending, type PickState } from "../../../../../lib/jira-connect.ts";
import { pickCaller } from "../../../../connect/flow.ts";
import { jira, verificationStore } from "../../../../connect/jira/flow.ts";
import { backToSettings } from "../../../../connect/server.ts";

export async function connectPickedSite(formData: FormData) {
  const { pick, pool, userId, membership, clearPick } = await pickCaller<PickState>(jira);
  const config = jira.config();
  if (!config) backToSettings({ jira: "unavailable" });

  const store = await verificationStore();
  const consent = await loadPending(store, config.ring, pick);
  if (!consent) backToSettings({ jira: "expired" });
  // The access token lasts an hour and the consent fifteen minutes, so it is still good
  const site = consent.sites.find((s) => s.cloudId === formData.get("site") && s.blocked === null);
  if (!site) backToSettings({ jira: "error" });

  const { tenant } = membership;
  let notice: { jira: string; account: string };
  try {
    const result = await connectSite(pool, config.ring, new AtlassianClient(config), {
      consent,
      site,
      projectIds: formData.getAll("project").map(String),
      tenant,
      userId,
    });
    if (result.ok) {
      after(() => handOffAgainLater(pool, { source: "jira", accountId: result.host, tenant }));
      console.log(`[connect] ${userId} connected jira ${result.host} to ${tenant}`);
      notice = { jira: "connected", account: result.host };
    } else {
      notice = { jira: result.reason, account: site.host };
    }
  } catch (error) {
    console.warn(`[connect] Jira connect of ${site.host} for ${tenant} failed: ${(error as Error).message}`);
    // The 5-per-user limit is the one an owner can fix themselves
    const limit = error instanceof AtlassianError && /limit/i.test(error.message);
    notice = { jira: limit ? "limit" : "error", account: site.host };
  }
  // Back to the picker, consent kept, to tick some
  if (notice.jira === "no-projects") redirect(`/connect/jira/pick?none=${encodeURIComponent(site.cloudId)}`);
  await deletePending(store, pick.pendingId);
  clearPick();
  backToSettings(notice);
}
