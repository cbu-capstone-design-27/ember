// Connect GitHub, existing installations (EMBER-130, ADR 0010): after the
// owner signs in to GitHub, the callback lists the `ember-ingest`
// installations they can see and stores them in a signed cookie for ten
// minutes. This page shows them; the ones they administer and nobody has
// connected can be ticked and connected.

import type { Metadata } from "next";
import { trip } from "../../../../../lib/github-connect.ts";
import { requireOrganization } from "../../../../../lib/session.ts";
import { readPick } from "../../../../connect/flow.ts";
import type { GitHubPick } from "../../../../connect/github/flow.ts";
import { CheckRow, ConnectFoot, Section, SettingsPage } from "../../../settings/section.tsx";
import styles from "../../../settings/settings.module.css";
import { connectPicked } from "./actions.ts";

export const metadata: Metadata = { title: "Connect GitHub" };

export default async function PickInstallationsPage() {
  const user = await requireOrganization("/settings");
  const usable = await readPick<GitHubPick>(trip, user);

  return (
    <SettingsPage title="Connect GitHub">
      <Section id="installations" title="Your ember-ingest installations">
        {!usable ? (
          <p className={styles.empty}>
            This list expired. <a href="/connect/github?existing=1">Sign in to GitHub again</a> to see your installations.
          </p>
        ) : usable.pick.candidates.length === 0 ? (
          <p className={styles.empty}>
            GitHub lists no installations of the App for your account. <a href="/connect/github">Install it</a> instead.
          </p>
        ) : (
          <form action={connectPicked}>
            <ul className={styles.list} role="list">
              {usable.pick.candidates.map((c) => (
                <CheckRow
                  key={c.installationId}
                  name="installation"
                  value={c.installationId}
                  disabled={c.blocked !== null}
                  title={c.login}
                  detail={c.blocked ?? `${c.type === "Organization" ? "Organization" : "Personal account"} · installation ${c.installationId}`}
                />
              ))}
            </ul>
            <ConnectFoot className={styles.inline} hint={<>Connecting files its data under {usable.organization.name}.</>}>
              <button className="btn btn-primary" type="submit" disabled={usable.pick.candidates.every((c) => c.blocked !== null)}>
                Connect selected
              </button>
            </ConnectFoot>
          </form>
        )}
      </Section>
    </SettingsPage>
  );
}
