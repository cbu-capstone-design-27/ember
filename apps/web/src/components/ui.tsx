// The small pieces every form uses. The classes are in app/globals.css.

import type { ButtonHTMLAttributes, LabelHTMLAttributes, ReactNode } from "react";
import { AlertIcon } from "./icons.tsx";

/** A button that shows a spinner while `busy`. */
export function BusyButton({ busy, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { busy: boolean }) {
  return (
    <button {...props}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A labelled control, with a hint under it. `hintId` is for the control's `aria-describedby`. */
export function Field({
  label,
  hint,
  hintId,
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement> & { label: ReactNode; hint?: ReactNode; hintId?: string }) {
  return (
    <label className="field" {...props}>
      <span className="field-label">{label}</span>
      {children}
      {hint && (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      )}
    </label>
  );
}

/** What went wrong, or nothing. */
export function FormError({ icon, className = "", children }: { icon?: boolean; className?: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p className={`alert alert-error ${className}`} role="alert">
      {icon && <AlertIcon />}
      {icon ? <span>{children}</span> : children}
    </p>
  );
}

export type Status = { kind: "error" | "success"; text: string } | null;

/** How a save went. */
export function StatusLine({ status }: { status: Status }) {
  if (status?.kind === "error") return <FormError>{status.text}</FormError>;
  return (
    status && (
      <p className="alert" role="status">
        {status.text}
      </p>
    )
  );
}
