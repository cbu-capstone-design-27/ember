// Connect GitHub (EMBER-130, ADR 0010). `/connect/github` installs the App;
// with `?existing=1` it signs the person in to GitHub instead, to pick an
// installation that already exists. GitHub comes back to ./callback after an
// install with `code`, `installation_id` and `setup_action`, or after the
// plain sign-in with `code` only.
//
// The installation is accepted only if GitHub lists it for the user the
// `code` belongs to. `installation_id` alone proves nothing: anyone can type
// one into the callback's URL.

import { after } from "next/server";
import { connectAccount, handOffAgainLater, heldAccounts } from "../../../lib/connections.ts";
import {
  authorizeUrl,
  candidateInstallations,
  GitHubClient,
  githubAppConfig,
  installUrl,
  PICK_TTL_SECONDS,
  trip,
  verifyInstallation,
  withUserToken,
  type Candidate,
  type GitHubAppConfig,
  type GitHubConnectState,
} from "../../../lib/github-connect.ts";
import type { ConnectFlow, PickState } from "../flow.ts";

/** The existing-installation picker's cookie: what the callback found, checked against GitHub. */
export interface GitHubPick extends PickState {
  candidates: Candidate[];
}

export const github: ConnectFlow<GitHubAppConfig, GitHubConnectState> = {
  source: "github",
  name: "GitHub",
  trip,
  config: githubAppConfig,
  start: (config, state, callbackUrl, params) =>
    params.has("existing")
      ? { url: authorizeUrl(config, state, callbackUrl), keep: { mode: "existing" } }
      : { url: installUrl(config, state), keep: { mode: "install" } },
  // An organization member asked an owner to approve the install. There is no installation yet
  early: (params) => (params.get("setup_action") === "request" ? "requested" : null),
  // An install started on GitHub's own page comes back without our state, so we can't tell which
  // organization it is for. The existing-installation path picks it up
  unmatched: (params) => (params.get("installation_id") ? "installed" : null),
  async finish({ code, params, callbackUrl, config, pool, saved, userId, membership, done, pick }) {
    const client = new GitHubClient(config);
    if (saved.mode === "install") {
      const installation = await withUserToken(client, code, callbackUrl, (token) => verifyInstallation(client, token, params.get("installation_id") ?? ""));
      if (!installation) return done("not-yours");
      const input = {
        source: "github",
        accountId: String(installation.id),
        tenant: membership.tenant,
        label: installation.account.login,
        externalId: String(installation.account.id),
        userId,
      };
      const result = await connectAccount(pool, input);
      if (!result.ok) return done("other-tenant", installation.account.login);
      after(() => handOffAgainLater(pool, input));
      return done("connected", installation.account.login);
    }

    const found = await withUserToken(client, code, callbackUrl, (token) => candidateInstallations(client, token));
    const held = await heldAccounts(
      pool,
      "github",
      found.map((c) => ({ accountId: c.installationId, externalId: c.accountId })),
    );
    const candidates = found.map((c): Candidate => {
      const holder = held.get(c.installationId);
      if (holder && holder.tenant !== membership.tenant) return { ...c, blocked: "Connected to another Ember organization." };
      if (holder?.connected) return { ...c, blocked: "Already connected." };
      return c;
    });
    return pick({ candidates }, PICK_TTL_SECONDS);
  },
};
