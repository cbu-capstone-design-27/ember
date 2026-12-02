// Connect Jira, step 3 (EMBER-131, ADR 0010): the sites the owner's consent
// covers, each with its projects. Ticking projects and connecting one site
// registers a webhook for those projects and maps the site to the
// organization. The consent waits server side for fifteen minutes.

import type { Metadata } from "next";
import { FormError } from "../../../../../components/ui.tsx";
import { loadPending, type PickState } from "../../../../../lib/jira-connect.ts";
import { requireOrganization } from "../../../../../lib/session.ts";
import { readPick } from "../../../../connect/flow.ts";
import { jira, verificationStore } from "../../../../connect/jira/flow.ts";
import { keyRing } from "../../../../connect/server.ts";
import { CheckRow, ConnectFoot, Section, SettingsPage } from "../../../settings/section.tsx";
import styles from "../../../settings/settings.module.css";
import { connectPickedSite } from "./actions.ts";

export const metadata: Metadata = { title: "Connect Jira" };

export default async function PickJiraSitePage({ searchParams }: { searchParams: Promise<{ none?: string | string[] }> }) {
  const { none } = await searchParams;
  const user = await requireOrganization("/settings");
  const usable = await readPick<PickState>(jira.trip, user);
  const ring = keyRing("api");
  const consent = usable && ring ? await loadPending(await verificationStore(), ring, usable.pick) : null;

  return (
    <SettingsPage title="Connect Jira">
      {!consent ? (
        <Section id="sites" title="Jira sites">
          <p className={styles.empty}>
            This consent expired. <a href="/connect/jira">Connect Jira again</a> to see your sites.
          </p>
        </Section>
      ) : (
        consent.sites.map((site) => (
          <Section key={site.cloudId} id={`site-${site.cloudId}`} title={site.name} hint={site.host}>
            {site.blocked ? (
              <p className={styles.empty}>{site.blocked}</p>
            ) : (
              <form action={connectPickedSite}>
                {none === site.cloudId && <FormError className={styles.notice}>Tick at least one project.</FormError>}
                <input type="hidden" name="site" value={site.cloudId} />
                <ul className={styles.list} role="list">
                  {site.projects.map((project) => (
                    <CheckRow key={project.id} name="project" value={project.id} title={project.name} detail={project.key} />
                  ))}
                </ul>
                {site.more && <p className="field-hint">The site has more projects than this list shows.</p>}
                <ConnectFoot
                  className={styles.inline}
                  hint={`Ember receives changes to the ticked projects as ${consent.atlassian.displayName || "the Jira user who consented"}, and files them under ${usable?.organization.name}.`}
                >
                  <button className="btn btn-primary" type="submit">
                    Connect {site.host}
                  </button>
                </ConnectFoot>
              </form>
            )}
          </Section>
        ))
      )}
    </SettingsPage>
  );
}
