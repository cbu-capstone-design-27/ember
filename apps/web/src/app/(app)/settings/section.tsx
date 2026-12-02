// The layout of Settings and the connect pages: a title, then ruled sections.

import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";
import styles from "./settings.module.css";

export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{title}</h1>
      </header>
      {children}
    </div>
  );
}

/** `id` names the heading, `anchor` the section itself, for links to it. */
export function Section({ id, anchor, title, hint, children }: { id: string; anchor?: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section id={anchor} className={styles.section} aria-labelledby={id}>
      <div className={styles.aside}>
        <h2 id={id}>{title}</h2>
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** One row of a list: what it is, a line about it, and its badges and buttons. */
export function ListRow({ title, detail, children }: { title: string; detail: ReactNode; children?: ReactNode }) {
  return (
    <li className={styles.listRow}>
      <div className={styles.listText}>
        <b>{title}</b>
        <span>{detail}</span>
      </div>
      {children}
    </li>
  );
}

/** A connect picker's row: a checkbox with what it stands for. */
export function CheckRow({ title, detail, ...input }: InputHTMLAttributes<HTMLInputElement> & { title: string; detail: string }) {
  return (
    <li className={styles.listRow}>
      <label className={styles.checkRow}>
        <input type="checkbox" {...input} />
        <span className={styles.listText}>
          <b>{title}</b>
          <span>{detail}</span>
        </span>
      </label>
    </li>
  );
}

/** A connect form's foot: a hint, the way back to Settings, and the button that goes on. */
export function ConnectFoot({ className = "", hint, back = "Cancel", children }: { className?: string; hint?: ReactNode; back?: string; children: ReactNode }) {
  return (
    <div className={`${styles.formActions} ${className}`}>
      {hint && <span className="field-hint">{hint}</span>}
      <Link className="btn btn-ghost" href="/settings#connections">
        {back}
      </Link>
      {children}
    </div>
  );
}
