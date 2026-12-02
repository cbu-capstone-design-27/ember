// A page outside the app's sidebar (onboarding, organizations, invites): the
// wordmark and Log out on top, one column under it.

import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "./brand.tsx";
import { SignOutButton } from "./nav.tsx";
import styles from "./bare-page.module.css";

export function BarePage({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" aria-label="Ember home" className={styles.brand}>
          <Wordmark size={20} />
        </Link>
        <div className={styles.headerActions}>
          {action}
          <SignOutButton />
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

export function Intro({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.intro}>
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}
