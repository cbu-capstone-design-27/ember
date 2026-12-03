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

export const metadata: Metadata = { title: "Organizations" };

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface" aria-labelledby={id}>
      <div className="flex h-control-lg items-center border-b border-b-line px-4">
        <h2 className="text-sm font-medium" id={id}>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ title, detail, children }: { title: string; detail: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3 not-first:border-t not-first:border-t-line">
      <div className="grid min-w-0 gap-0.5 text-sm">
        <b>{title}</b>
        <span className="text-xs text-fg-3">{detail}</span>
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

      <div className="grid gap-6">
        {invitations.length > 0 && (
          <Panel id="invites" title="Invitations">
            <ul className="grid" role="list">
              {invitations.map((invite) => (
                <Row key={invite.id} title={invite.organizationName ?? "An organization"} detail={<>As {invite.role}. Expires {DATE.format(invite.expiresAt)}.</>}>
                  <InvitationActions invitationId={invite.id} />
                </Row>
              ))}
            </ul>
          </Panel>
        )}

        <Panel id="yours" title="Your organizations">
          <ul className="grid" role="list">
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
          <p className="p-4 text-sm text-fg-2">
            Ask one of its owners or admins to invite <b className="font-medium text-fg">{user.email}</b>. The invite shows up here, or open the link
            they send you.
          </p>
        </Panel>
      </div>
    </BarePage>
  );
}
