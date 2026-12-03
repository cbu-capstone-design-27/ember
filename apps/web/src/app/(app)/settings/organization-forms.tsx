"use client";

// Settings → Organization (EMBER-124): invite people, see and revoke open
// invites, and (Ember admins only) link the organization to an existing tenant.
// Invites aren't emailed yet: the inviter copies the link and sends it.

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "../../../lib/auth-client.ts";
import { authErrorMessage } from "../../../lib/auth-errors.ts";
import { tenantProblem, TENANT_MAX_LENGTH } from "../../../lib/tenant.ts";
import { Empty, List, ListRow } from "./section.tsx";
import { linkOrganizationTenant } from "./actions.ts";
import { BusyButton, Field, FormError, StatusLine, type Status } from "../../../components/ui.tsx";

const formActions = "flex items-center justify-end gap-4";

function inviteLink(id: string) {
  return `${window.location.origin}/invite/${id}`;
}

/** Copies the link where the browser allows it (the clipboard needs HTTPS or localhost). */
function CopyLinkButton({ invitationId }: { invitationId: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(inviteLink(invitationId));
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt("Copy the invite link:", inviteLink(invitationId));
        }
      }}
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

export function InviteForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setLink(null);
    const invited = email.trim();
    const { data, error } = await authClient.organization.inviteMember({ email: invited, role, organizationId });
    setBusy(false);
    if (error || !data) return setError(authErrorMessage(error, "Couldn't create the invite. Try again."));
    setLink({ email: invited, url: inviteLink(data.id) });
    setEmail("");
    router.refresh();
  }

  return (
    <form className="grid gap-4 p-4" onSubmit={onSubmit}>
      <div className="grid grid-cols-[minmax(0,1fr)_10rem] gap-4 max-600:grid-cols-1">
        <Field label="Email">
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            autoComplete="off"
            required
          />
        </Field>
        <Field label="Role">
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")}>
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
      </div>
      <FormError>{error}</FormError>
      {link && (
        <Field
          label={`Send this link to ${link.email}`}
          role="status"
          hint={<>Ember doesn&apos;t email invites yet. The link works for a week, and only for {link.email}. It also shows up when they log in.</>}
        >
          <input className="input" value={link.url} readOnly onFocus={(e) => e.target.select()} />
        </Field>
      )}
      <div className={formActions}>
        <span className="field-hint mr-auto">Admins can invite people too. Members can&apos;t.</span>
        <BusyButton busy={busy} className="btn btn-primary" type="submit" disabled={busy || !email.trim()}>
          Create invite
        </BusyButton>
      </div>
    </form>
  );
}

export function InvitationList({ invitations }: { invitations: Array<{ id: string; email: string; role: string; expires: string }> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function revoke(invitationId: string) {
    setBusy(invitationId);
    setError(null);
    const { error } = await authClient.organization.cancelInvitation({ invitationId });
    setBusy(null);
    if (error) return setError(authErrorMessage(error, "Couldn't revoke the invite."));
    router.refresh();
  }

  if (invitations.length === 0) return <Empty>No open invites.</Empty>;
  return (
    <>
      <FormError className="mx-4 mt-0 mb-4">{error}</FormError>
      <List>
        {invitations.map((invite) => (
          <ListRow key={invite.id} title={invite.email} detail={<>{invite.role} · expires {invite.expires}</>}>
            <div className="flex gap-1">
              <CopyLinkButton invitationId={invite.id} />
              <BusyButton busy={busy === invite.id} type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => revoke(invite.id)}>
                Revoke
              </BusyButton>
            </div>
          </ListRow>
        ))}
      </List>
    </>
  );
}

export function TenantLinkForm({ organizationId, tenant }: { organizationId: string; tenant: string }) {
  const router = useRouter();
  const [value, setValue] = useState(tenant);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const problem = value ? tenantProblem(value) : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    const result = await linkOrganizationTenant(organizationId, value);
    setBusy(false);
    if (!result.ok) return setStatus({ kind: "error", text: result.error });
    setStatus({ kind: "success", text: `Linked to ${value}.` });
    router.refresh();
  }

  return (
    <form className="grid gap-4 p-4" onSubmit={onSubmit}>
      <Field
        label="Tenant"
        hintId="tenant-hint"
        hint={problem ??
            "Which data this organization sees, such as ember-development. Each tenant belongs to one organization. Only Ember admins see this."}
      >
        <input
          className="input"
          value={value}
          onChange={(e) => setValue(e.target.value.trim())}
          maxLength={TENANT_MAX_LENGTH}
          spellCheck={false}
          required
          aria-invalid={problem ? true : undefined}
          aria-describedby="tenant-hint"
        />
      </Field>
      <StatusLine status={status} />
      <div className={formActions}>
        <BusyButton busy={busy} className="btn btn-primary" type="submit" disabled={busy || !value || value === tenant || problem !== null}>
          Link tenant
        </BusyButton>
      </div>
    </form>
  );
}
