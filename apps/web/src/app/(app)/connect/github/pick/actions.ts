"use server";

// Connect GitHub, existing installations (EMBER-130, ADR 0010): connect the
// ones the owner ticked on the picker. Only installations the callback found
// and cleared are accepted; the signed picker cookie holds that list, so the
// browser can't add one.

import { after } from "next/server";
import { connectAccount, handOffAgainLater } from "../../../../../lib/connections.ts";
import { pickCaller } from "../../../../connect/flow.ts";
import { github, type GitHubPick } from "../../../../connect/github/flow.ts";
import { backToSettings } from "../../../../connect/server.ts";

export async function connectPicked(formData: FormData) {
  const { pick, pool, userId, membership, clearPick } = await pickCaller<GitHubPick>(github);
  const wanted = new Set(formData.getAll("installation").map(String));
  const chosen = pick.candidates.filter((c) => c.blocked === null && wanted.has(c.installationId));
  if (chosen.length === 0) backToSettings({ github: "none" });

  const connected: string[] = [];
  let refused: string | undefined;
  for (const candidate of chosen) {
    const input = {
      source: "github",
      accountId: candidate.installationId,
      tenant: membership.tenant,
      label: candidate.login,
      externalId: candidate.accountId,
      userId,
    };
    const result = await connectAccount(pool, input);
    if (!result.ok) {
      refused ??= candidate.login;
      continue;
    }
    connected.push(candidate.login);
    after(() => handOffAgainLater(pool, input));
  }
  clearPick();
  if (refused) backToSettings({ github: "other-tenant", account: refused });
  backToSettings({ github: "connected", account: connected.join(", ") });
}
