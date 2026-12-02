"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordInput } from "../../../components/password-input.tsx";
import { authClient } from "../../../lib/auth-client.ts";
import { authErrorMessage } from "../../../lib/auth-errors.ts";
import { BusyButton, Field, FormError } from "../../../components/ui.tsx";
import styles from "../auth.module.css";

export function LoginForm({ next, signupHref }: { next: string; signupHref: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      setBusy(false);
      setError(authErrorMessage(error, "Couldn't log in. Try again."));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <>
      <div className={styles.heading}>
        <h1>Welcome back</h1>
      </div>
      <form className={styles.form} onSubmit={onSubmit}>
        <Field label="Email">
          <input className="input" name="email" type="email" autoComplete="email" placeholder="you@company.com" required autoFocus />
        </Field>
        <Field label="Password">
          <PasswordInput name="password" autoComplete="current-password" required />
        </Field>
        <FormError icon>{error}</FormError>
        <BusyButton busy={busy} type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </BusyButton>
      </form>
      <p className={styles.switch}>
        New to Ember?{" "}
        <Link className="link" href={signupHref}>
          Create an account
        </Link>
      </p>
    </>
  );
}
