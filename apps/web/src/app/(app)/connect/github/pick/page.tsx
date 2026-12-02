// Connect GitHub, existing installations (EMBER-130, ADR 0010): after the
// owner signs in to GitHub, the callback lists the `ember-ingest`
// installations they can see and stores them in a signed cookie for ten
// minutes. This page shows them; the ones they administer and nobody has
// connected can be ticked and connected.

import type { Metadata } from "next";
import Link from "next/link";
import { trip } from "../../../../../lib/github-connect.ts";
import { requireOrganization } from "../../../../../lib/session.ts";
import { readPick } from "../../../../connect/flow.ts";
import type { GitHubPick } from "../../../../connect/github/flow.ts";
import styles from "../../../settings/settings.module.css";
import { connectPicked } from "./actions.ts";

export const metadata: Metadata = { title: "Connect GitHub" };

export default async function PickInstallationsPage() {
  const user = await requireOrganization("/settings");
  const usable = await readPick<GitHubPick>(trip, user);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Connect GitHub</h1>
      </header>
      <section className={styles.section} aria-labelledby="installations">
        <div className={styles.aside}>
          <h2 id="installations">Your ember-ingest installations</h2>
        </div>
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
                <li key={c.installationId} className={styles.listRow}>
                  <label className={styles.checkRow}>
                    <input type="checkbox" name="installation" value={c.installationId} disabled={c.blocked !== null} />
                    <span className={styles.listText}>
                      <b>{c.login}</b>
                      <span>{c.blocked ?? `${c.type === "Organization" ? "Organization" : "Personal account"} · installation ${c.installationId}`}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className={`${styles.inline} ${styles.formActions}`}>
              <span className="field-hint">Connecting files its data under {usable.organization.name}.</span>
              <Link className="btn btn-ghost" href="/settings#connections">
                Cancel
              </Link>
              <button className="btn btn-primary" type="submit" disabled={usable.pick.candidates.every((c) => c.blocked !== null)}>
                Connect selected
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
