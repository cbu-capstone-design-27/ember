// Create or join an organization (EMBER-124), where the sidebar's menu leads
// to make or join another one. Invites addressed to the user's email wait here.
// Every user already has a personal workspace (EMBER-165), so nobody is sent
// here for lack of one.

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BarePage, Intro } from "../../components/bare-page.tsx";
import { getAuth } from "../../lib/auth.ts";
import { invitationsFor } from "../../lib/organizations.ts";
import { getCurrentOrganizations, requireUser } from "../../lib/session.ts";
import { CreateOrganizationForm, InvitationActions, OpenOrganizationButton } from "./forms.tsx";
import styles from "./organizations.module.css";

export const metadata: Metadata = { title: "Organizations" };

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <div className={styles.panelHead}>
        <h2 id={id}>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ title, detail, children }: { title: string; detail: ReactNode; children: ReactNode }) {
  return (
    <li className={styles.row}>
      <div className={styles.rowText}>
        <b>{title}</b>
        <span>{detail}</span>
      </div>
      {children}
    </li>
  );
}

export default async function OrganizationsPage() {
  const user = await requireUser("/organizations");
  const [{ memberships }, invitations] = await Promise.all([getCurrentOrganizations(), invitationsFor(getAuth(), user.email)]);

  return (
    <BarePage
      action={
        <Link href="/dashboard" className="btn btn-ghost btn-sm">
          Back to the dashboard
        </Link>
      }
    >
      <Intro title="Organizations">
        An organization is a project your team works on together: its members see the same tickets, pull requests and
        discussions. You can belong to several.
      </Intro>

      <div className={styles.panels}>
        {invitations.length > 0 && (
          <Panel id="invites" title="Invitations">
            <ul className={styles.rows} role="list">
              {invitations.map((invite) => (
                <Row key={invite.id} title={invite.organizationName ?? "An organization"} detail={<>As {invite.role}. Expires {DATE.format(invite.expiresAt)}.</>}>
                  <InvitationActions invitationId={invite.id} />
                </Row>
              ))}
            </ul>
          </Panel>
        )}

        <Panel id="yours" title="Your organizations">
          <ul className={styles.rows} role="list">
            {memberships.map((org) => (
              <Row key={org.id} title={org.name} detail={<>{org.slug} · {org.role}</>}>
                <OpenOrganizationButton organizationId={org.id} />
              </Row>
            ))}
          </ul>
        </Panel>

        <Panel id="create" title="Create an organization">
          <CreateOrganizationForm />
        </Panel>

        <Panel id="join" title="Join an organization">
          <p className={styles.note}>
            Ask one of its owners or admins to invite <b>{user.email}</b>. The invite shows up here, or open the link
            they send you.
          </p>
        </Panel>
      </div>
    </BarePage>
  );
}
