// Connect Slack (EMBER-148, ADR 0010): an owner installs Ember's app through
// Slack's OAuth v2 install screen. The code becomes the workspace's bot token.
// `oauth.v2.access` names the workspace, and only someone Slack lets install
// apps there gets a code, which is the proof of ownership. The mapping and the
// token are written together, then the deliveries intake stored for the
// workspace go to enrich.

import { after } from "next/server";
import { handOffAgainLater } from "../../../lib/connections.ts";
import type { ConnectState } from "../../../lib/signed-cookies.ts";
import { authorizeUrl, connectWorkspace, missingScopes, SlackClient, slackAppConfig, SlackError, SOURCE, trip, type SlackAppConfig } from "../../../lib/slack-connect.ts";
import type { KeyRing } from "../../../lib/source-credentials.ts";
import type { ConnectFlow } from "../flow.ts";
import { withApiRing } from "../server.ts";

export const slack: ConnectFlow<SlackAppConfig & { ring: KeyRing }, ConnectState> = {
  source: "slack",
  name: "Slack",
  trip,
  config: () => withApiRing(slackAppConfig()),
  start: (config, state, callbackUrl) => ({ url: authorizeUrl(config, state, callbackUrl) }),
  async finish({ code, callbackUrl, config, pool, userId, membership: { tenant }, done }) {
    try {
      const install = await new SlackClient(config).exchangeCode(code, callbackUrl);
      const missing = missingScopes(install.scope);
      if (missing.length > 0) {
        // The app's configured scopes don't match the manifest's. Not uninstalled here: the workspace
        // may already be connected, to this organization or another, on this same app
        console.warn(`[connect] Slack ${install.teamId} granted without ${missing.join(", ")}`);
        return done("scopes");
      }
      const result = await connectWorkspace(pool, config.ring, { install, tenant, userId });
      // The app stays installed for the tenant that holds the workspace; its token there is unchanged
      if (!result.ok) return done("other-tenant");
      after(() => handOffAgainLater(pool, { source: SOURCE, accountId: install.teamId, tenant }));
      return done(result.reconnected ? "reconnected" : "connected", install.teamId);
    } catch (error) {
      if (error instanceof SlackError && error.code === "enterprise_install") return done("enterprise");
      throw error;
    }
  },
};
