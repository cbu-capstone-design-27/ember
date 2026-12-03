"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "../../../lib/auth-client.ts";
import { BusyButton, Field, FormError } from "../../../components/ui.tsx";
import { decide } from "./actions.ts";

type Outcome = "approved" | "denied" | "expired" | "invalid" | "taken";

const MESSAGES: Record<Outcome, { title: string; text: string }> = {
  approved: {
    title: "The CLI is signed in",
    text: "You can close this tab and go back to your terminal.",
  },
  denied: {
    title: "Sign-in denied",
    text: "The CLI was not signed in. Run ember auth login again if you meant to approve it.",
  },
  expired: {
    title: "This code has expired",
    text: "Codes last 30 minutes. Run ember auth login again for a new one.",
  },
  invalid: {
    title: "We don't recognize that code",
    text: "Check the code in your terminal and enter it below, or run ember auth login again.",
  },
  taken: {
    title: "Another account has this code",
    text: "It was opened by a different account first. Run ember auth login again for a new code.",
  },
};

export function DeviceMessage({ state }: { state: Outcome }) {
  const { title, text } = MESSAGES[state];
  return (
    <>
      <div className="mb-8 grid gap-3">
        <h1>{title}</h1>
        <p className="text-sm text-fg-2">{text}</p>
      </div>
      {state === "invalid" && <CodeInput />}
    </>
  );
}

/** For a visit to /device without a code: type the one the terminal shows. */
export function DeviceCodeForm() {
  return (
    <>
      <div className="mb-8 grid gap-3">
        <h1>Sign in to the Ember CLI</h1>
        <p className="text-sm text-fg-2">
          Enter the code <code>ember auth login</code> printed in your terminal.
        </p>
      </div>
      <CodeInput />
    </>
  );
}

function CodeInput() {
  return (
    <form className="grid gap-4" method="get" action="/device">
      <Field label="Code">
        <input className="input font-mono tracking-[0.12em] uppercase" name="user_code" placeholder="ABCD-EFGH" autoComplete="off" autoCapitalize="characters" spellCheck={false} required autoFocus />
      </Field>
      <button type="submit" className="btn btn-primary btn-lg btn-block mt-2">
        Continue
      </button>
    </form>
  );
}

export function DeviceApproval({ userCode, code, email, here }: { userCode: string; code: string; email: string; here: string }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState<"approve" | "deny" | "switch" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const backHere = `/login?next=${encodeURIComponent(here)}`;

  async function onDecide(action: "approve" | "deny") {
    setBusy(action);
    setError(null);
    try {
      const { state } = await decide(userCode, action);
      if (state === "signed-out") return router.replace(backHere);
      if (state === "changed") return router.refresh(); // the page shows what happened instead
      setOutcome(state);
    } catch {
      setError("Couldn't reach Ember. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function switchAccount() {
    setBusy("switch");
    await authClient.signOut();
    router.replace(backHere);
    router.refresh();
  }

  if (outcome) return <DeviceMessage state={outcome} />;
  return (
    <>
      <div className="mb-8 grid gap-3">
        <h1>Sign in to the Ember CLI</h1>
        <p className="text-sm text-fg-2">
          Approve only if this code matches the one in your terminal. The CLI will be signed in as <b>{email}</b>.
        </p>
      </div>
      <p className="mb-6 rounded-lg border border-line bg-surface p-5 text-center font-mono text-xl tracking-[0.16em]" aria-label="Code">
        {code}
      </p>
      <div className="grid gap-4">
        <FormError icon>{error}</FormError>
        <BusyButton busy={busy === "approve"} type="button" className="btn btn-primary btn-lg btn-block" disabled={busy !== null} onClick={() => onDecide("approve")}>
          {busy === "approve" ? "Approving…" : "Approve"}
        </BusyButton>
        <button type="button" className="btn btn-secondary btn-lg btn-block mt-2" disabled={busy !== null} onClick={() => onDecide("deny")}>
          {busy === "deny" ? "Denying…" : "Deny"}
        </button>
      </div>
      <p className="mt-6 text-sm text-fg-2">
        Not {email}?{" "}
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={switchAccount}>
          {busy === "switch" ? "Signing out…" : "Use another account"}
        </button>
      </p>
    </>
  );
}
