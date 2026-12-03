// The layout of Settings and the connect pages: a title, then ruled sections.

import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";

const row = "flex items-center justify-between gap-4 px-4 py-3 not-first:border-t not-first:border-t-line";
const text = "grid min-w-0 gap-0.5 text-sm";
const detailText = "overflow-hidden text-xs text-ellipsis text-fg-3";

export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-192 gap-6 px-8 pt-8 pb-16 max-900:px-4 max-900:pt-5 max-900:pb-12">
      <header className="pb-2">
        <h1>{title}</h1>
      </header>
      {children}
    </div>
  );
}

/** `id` names the heading, `anchor` the section itself, for links to it. */
export function Section({ id, anchor, title, hint, children }: { id: string; anchor?: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section id={anchor} className="overflow-hidden rounded-lg border border-line bg-surface" aria-labelledby={id}>
      <div className="flex h-control-lg items-center border-b border-b-line px-4">
        <h2 className="text-sm font-medium" id={id}>{title}</h2>
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** A ruled list; right under a section's head, the head's rule is enough. */
export function List({ children }: { children: ReactNode }) {
  return (
    <ul className="grid border-t border-t-line [div+&]:border-t-0" role="list">
      {children}
    </ul>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="border-t border-t-line px-4 py-3 text-sm text-fg-3">{children}</p>;
}

/** One row of a list: what it is, a line about it, and its badges and buttons. */
export function ListRow({ title, detail, children }: { title: string; detail: ReactNode; children?: ReactNode }) {
  return (
    <li className={row}>
      <div className={text}>
        <b className="font-medium">{title}</b>
        <span className={detailText}>{detail}</span>
      </div>
      {children}
    </li>
  );
}

/** A connect picker's row: a checkbox with what it stands for. */
export function CheckRow({ title, detail, ...input }: InputHTMLAttributes<HTMLInputElement> & { title: string; detail: string }) {
  return (
    <li className={row}>
      <label className="flex min-w-0 items-center gap-3 [&_input:disabled+span]:opacity-60">
        <input type="checkbox" {...input} />
        <span className={text}>
          <b className="font-medium">{title}</b>
          <span className={detailText}>{detail}</span>
        </span>
      </label>
    </li>
  );
}

/** A connect form's foot: a hint, the way back to Settings, and the button that goes on. */
export function ConnectFoot({ className = "", hint, back = "Cancel", children }: { className?: string; hint?: ReactNode; back?: string; children: ReactNode }) {
  return (
    <div className={`flex items-center justify-end gap-4 ${className}`}>
      {hint && <span className="field-hint mr-auto">{hint}</span>}
      <Link className="btn btn-ghost" href="/settings#connections">
        {back}
      </Link>
      {children}
    </div>
  );
}
