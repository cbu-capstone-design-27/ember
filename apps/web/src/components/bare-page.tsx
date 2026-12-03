// A page outside the app's sidebar (onboarding, organizations, invites): the
// wordmark and Log out on top, one column under it.

import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "./brand.tsx";
import { SignOutButton } from "./nav.tsx";

export function BarePage({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-176 items-center justify-between gap-4 px-6 max-600:px-4">
        <Link href="/" aria-label="Ember home" className="text-fg no-underline">
          <Wordmark size={20} />
        </Link>
        <div className="flex items-center gap-2">
          {action}
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto max-w-176 px-6 pt-12 pb-16 max-600:px-4 max-600:pt-6">{children}</main>
    </div>
  );
}

export function Intro({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-8 grid gap-4">
      <h1 className="text-2xl">{title}</h1>
      <p className="leading-relaxed text-fg-2">{children}</p>
    </div>
  );
}
