"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordInput, passwordScore, SCORE_COLORS, SCORE_LABELS } from "../../../components/password-input.tsx";
import { authClient } from "../../../lib/auth-client.ts";
import { authErrorMessage } from "../../../lib/auth-errors.ts";
import { BusyButton, Field, FormError } from "../../../components/ui.tsx";
import { Steps } from "../steps.tsx";

const MIN_PASSWORD_LENGTH = 8; // matches lib/auth.ts

export function SignupForm({ next, loginHref }: { next: string; loginHref: string }) {
  const router = useRouter();
  const [error, setError] = useState<{ text: string; exists: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const score = passwordScore(password, MIN_PASSWORD_LENGTH);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      password,
    });
    if (error) {
      setBusy(false);
      setError({
        text: authErrorMessage(error, "Couldn't create the account. Try again."),
        exists: error.code?.startsWith("USER_ALREADY_EXISTS") ?? false,
      });
      return;
    }
    // Signing up also signs in. Next: pick the sources (or back to where the user was going).
    router.replace(next);
    router.refresh();
  }

  // Coming from somewhere else (e.g. the CLI's /device page), onboarding isn't the next step.
  const onboardingNext = next === "/onboarding";

  return (
    <>
      {onboardingNext && <Steps current={1} />}
      <div className="mb-8 grid gap-3">
        <h1>Create your account</h1>
        {!onboardingNext && <p className="text-sm text-fg-2">Then you&apos;ll go back to where you left off.</p>}
      </div>
      <form className="grid gap-4" onSubmit={onSubmit}>
        <Field label="Full name">
          <input className="input" name="name" autoComplete="name" placeholder="Ada Lovelace" required autoFocus maxLength={120} />
        </Field>
        <Field label="Work email">
          <input className="input" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
        </Field>
        <div className="field">
          <label className="field-label" htmlFor="password">
            Password
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="password-hint"
          />
          <div className="mt-0.5 grid grid-cols-[repeat(4,1fr)_auto] items-center gap-1" aria-hidden={password.length === 0}>
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className="h-0.5 rounded-full bg-surface-3 transition-[background-color] duration-180" style={{ background: score >= n ? SCORE_COLORS[score] : undefined }} />
            ))}
            <span className="ml-2 min-w-18 text-right text-xs text-fg-3">{password ? SCORE_LABELS[score] : ""}</span>
          </div>
          <span id="password-hint" className="field-hint">
            At least {MIN_PASSWORD_LENGTH} characters. Length beats symbols.
          </span>
        </div>
        {error && (
          <FormError icon>
            {error.text}{" "}
              {error.exists && (
                <Link className="link" href={loginHref}>
                  Log in instead
                </Link>
              )}
          </FormError>
        )}
        <BusyButton busy={busy} type="submit" className="btn btn-primary btn-lg btn-block mt-2" disabled={busy}>
          {busy ? "Creating your account…" : "Continue"}
        </BusyButton>
      </form>
      <p className="mt-6 text-sm text-fg-2">
        Already have an account?{" "}
        <Link className="link" href={loginHref}>
          Log in
        </Link>
      </p>
    </>
  );
}
