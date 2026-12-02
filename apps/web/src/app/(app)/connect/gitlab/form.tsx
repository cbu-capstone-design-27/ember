"use client";

// Connect GitLab's two steps (EMBER-149): connect the group with a read_api
// token, then paste the signing token GitLab generated for each webhook the
// owner adds. Neither token is shown again once submitted.

import { useActionState } from "react";
import { BusyButton, Field, FormError } from "../../../../components/ui.tsx";
import { ConnectFoot } from "../../settings/section.tsx";
import styles from "../../settings/settings.module.css";
import { addWebhookSigningToken, connectGitLab, type ConnectGitLabState, type SigningTokenState } from "./actions.ts";

export interface Group {
  accountId: string;
  label: string;
}

interface Common {
  organizationId: string;
  organizationName: string;
  webhookUrl: string;
  /** lib/gitlab-connect.ts's WEBHOOK_TRIGGERS, from the server. */
  triggers: readonly string[];
}

export function ConnectGitLabForm(props: Common) {
  const [state, action, pending] = useActionState(connectGitLab, { status: "idle" } as ConnectGitLabState);

  if (state.status === "connected") {
    return (
      <>
        <p className="alert" role="status">
          {state.reconnected ? "Reconnected" : "Connected"} <b>{state.label}</b> ({state.accountId}) to {props.organizationName}.
          {state.tokenKind === "personal" &&
            " It was connected with a personal access token, which shows only that its user can read the group. A group access token, which only the group's Owners can make, is stronger proof."}
          {state.expiresAt && ` The access token expires on ${state.expiresAt}: reconnect with a new one before then.`}
        </p>
        <WebhookSteps {...props} group={{ accountId: state.accountId, label: state.label }} count={null} />
      </>
    );
  }

  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="organizationId" value={props.organizationId} />
      <Field label="Instance URL" hint="https://gitlab.com, or your self-managed instance's address.">
        <input
          className="input"
          name="instance"
          type="url"
          defaultValue={state.status === "error" ? state.instance : "https://gitlab.com"}
          required
          autoComplete="off"
        />
      </Field>
      <Field label="Top-level group" hint={<>Its path, as in gitlab.com/acme. Every project under it is filed under {props.organizationName}.</>}>
        <input className="input" name="group" defaultValue={state.status === "error" ? state.group : ""} placeholder="acme" required autoComplete="off" />
      </Field>
      <Field
        label="Access token"
        hint="The read_api scope only, with the Reporter role or above. On Premium or Ultimate, a group access token (the group's Settings, Access tokens). On Free, a personal access token of a group member, ideally one kept for integrations."
      >
        <input className="input" name="token" type="password" required autoComplete="off" spellCheck={false} />
      </Field>
      {state.status === "error" && <FormError>{state.text}</FormError>}
      <ConnectFoot>
        <BusyButton busy={pending} className="btn btn-primary" type="submit" disabled={pending}>
          Connect GitLab
        </BusyButton>
      </ConnectFoot>
    </form>
  );
}

/** Add the webhook in GitLab, then paste its signing token. Repeatable: on Free, once per project. */
export function WebhookSteps({ organizationId, webhookUrl, triggers, group, count }: Common & { group: Group; count: number | null }) {
  const [state, action, pending] = useActionState(addWebhookSigningToken, { status: "idle" } as SigningTokenState);
  const stored = state.status === "added" ? state.count : count;

  return (
    <div className={styles.form}>
      <ol className="field-hint">
        <li>
          In GitLab, open Settings, Webhooks, Add new webhook: on the group with Premium or Ultimate, or on each project to ingest on Free.
        </li>
        <li>
          URL: <code>{webhookUrl}</code>
        </li>
        <li>Under Signing token, select Generate signing token, and copy it: GitLab shows it once.</li>
        <li>Tick {triggers.join(", ")}. Leave the confidential triggers off, then add the webhook.</li>
        <li>Paste the signing token below. For another project&apos;s webhook, repeat.</li>
      </ol>
      {/* React resets the form once the action is done, so the token doesn't stay in the field */}
      <form className={styles.form} action={action}>
        <input type="hidden" name="organizationId" value={organizationId} />
        <input type="hidden" name="accountId" value={group.accountId} />
        <Field
          label={`Signing token for ${group.label}`}
          hint={stored === null || stored === 0
              ? "Until one is added, Ember refuses this group's deliveries."
              : `Ember verifies this group's deliveries with ${stored} webhook${stored === 1 ? "'s" : "s'"} signing token${stored === 1 ? "" : "s"}.`}
        >
          <input className="input" name="signingToken" type="password" placeholder="whsec_…" required autoComplete="off" spellCheck={false} />
        </Field>
        {state.status === "error" && <FormError>{state.text}</FormError>}
        {state.status === "added" && (
          <p className="alert" role="status">
            {state.already ? "That webhook's token was already added." : "Added. To check it, choose Test, then Push events, on the webhook in GitLab: it should show a 200 from Ember."}
          </p>
        )}
        <ConnectFoot back="Done">
          <BusyButton busy={pending} className="btn btn-primary" type="submit" disabled={pending}>
            Add signing token
          </BusyButton>
        </ConnectFoot>
      </form>
    </div>
  );
}
