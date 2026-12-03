"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordInput } from "../../../components/password-input.tsx";
import { usePreview } from "../../../components/preview/store.tsx";
import { authClient } from "../../../lib/auth-client.ts";
import { authErrorMessage } from "../../../lib/auth-errors.ts";
import { BusyButton, Field, StatusLine, type Status } from "../../../components/ui.tsx";

const formActions = "flex items-center justify-end gap-4";

export function ProfileForm({ name, email, memberSince }: { name: string; email: string; memberSince: string }) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    const { error } = await authClient.updateUser({ name: value.trim() });
    setBusy(false);
    if (error) return setStatus({ kind: "error", text: authErrorMessage(error, "Couldn't save your name.") });
    setStatus({ kind: "success", text: "Saved." });
    router.refresh();
  }

  return (
    <form className="grid gap-4 p-4" onSubmit={onSubmit}>
      <Field label="Full name">
        <input className="input" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="name" required maxLength={120} />
      </Field>
      <Field label="Email" hintId="email-hint" hint={`Your sign-in email. Member since ${memberSince}.`}>
        <input className="input" value={email} readOnly aria-describedby="email-hint" />
      </Field>
      <StatusLine status={status} />
      <div className={formActions}>
        <BusyButton busy={busy} className="btn btn-primary" type="submit" disabled={busy || value.trim() === name || !value.trim()}>
          Save profile
        </BusyButton>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const next = String(form.get("newPassword") ?? "");
    if (next !== String(form.get("confirm") ?? "")) {
      setStatus({ kind: "error", text: "The new passwords don't match." });
      return;
    }
    setBusy(true);
    setStatus(null);
    const { error } = await authClient.changePassword({
      currentPassword: String(form.get("currentPassword") ?? ""),
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (error) return setStatus({ kind: "error", text: authErrorMessage(error, "Couldn't change your password.") });
    formEl.reset();
    setStatus({ kind: "success", text: "Password changed. Other sessions were signed out." });
  }

  return (
    <form className="grid gap-4 p-4" onSubmit={onSubmit}>
      <Field label="Current password">
        <PasswordInput name="currentPassword" autoComplete="current-password" required />
      </Field>
      <div className="grid grid-cols-2 gap-4 max-900:grid-cols-1">
        <Field label="New password">
          <PasswordInput name="newPassword" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput name="confirm" autoComplete="new-password" minLength={8} required />
        </Field>
      </div>
      <StatusLine status={status} />
      <div className={formActions}>
        <span className="field-hint mr-auto">Changing it signs you out everywhere else.</span>
        <BusyButton busy={busy} className="btn btn-secondary" type="submit" disabled={busy}>
          Change password
        </BusyButton>
      </div>
    </form>
  );
}

export function PreviewDataForm() {
  const { editCount, dismissed, reset, model } = usePreview();
  const changes = editCount + dismissed.length;
  return (
    <div className="grid gap-4 p-4">
      <p className="text-sm text-fg-2">
        The dashboard and the graph show <b className="font-medium text-fg">{model.ws.organization.name}</b>, a made-up team. You can act on it like real
        data: move tickets, comment, re-run checks, post in Slack. Changes are saved in this browser only.
      </p>
      <div className={formActions}>
        <span className="field-hint mr-auto">
          {changes === 0
            ? "You haven't changed anything yet."
            : `${editCount} change${editCount === 1 ? "" : "s"} and ${dismissed.length} dismissed insight${dismissed.length === 1 ? "" : "s"}.`}
        </span>
        <button type="button" className="btn btn-secondary" disabled={changes === 0} onClick={reset}>
          Reset preview data
        </button>
      </div>
    </div>
  );
}
