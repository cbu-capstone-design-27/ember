"use client";

// The sidebar's organization menu (EMBER-124): which organization the app is
// showing, the others the user belongs to, and the way to create or join one.
// The user's personal workspace (EMBER-165) is listed first, without a slug.
// Switching sets the session's active organization, so it persists.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "../lib/auth-client.ts";
import { CheckIcon, ChevronRightIcon } from "./icons.tsx";

export interface SwitcherOrg {
  id: string;
  name: string;
  slug: string;
  personal: boolean;
}

export function OrgSwitcher({ organizations, activeId }: { organizations: SwitcherOrg[]; activeId: string }) {
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const active = organizations.find((o) => o.id === activeId) ?? organizations[0];

  async function switchTo(id: string) {
    if (id === activeId) return menu.current?.removeAttribute("open");
    setBusy(id);
    const { error } = await authClient.organization.setActive({ organizationId: id });
    setBusy(null);
    menu.current?.removeAttribute("open");
    if (!error) router.refresh();
  }

  return (
    <details ref={menu} className="group relative">
      <summary className="flex h-control-sm cursor-pointer list-none items-center gap-2 rounded-sm px-2 text-sm font-medium hover:bg-surface-2 [&_svg]:flex-none [&_svg]:transform-[rotate(90deg)] [&_svg]:text-fg-3 [&_svg]:transition-[transform] group-open:[&_svg]:transform-[rotate(-90deg)] [&::-webkit-details-marker]:hidden" aria-label={`Organization: ${active?.name}. Switch organization`}>
        <span className="truncate">{active?.name}</span>
        {!active?.personal && <code className="ml-auto max-w-[45%] truncate text-2xs font-normal text-fg-3">{active?.slug}</code>}
        <ChevronRightIcon />
      </summary>
      <div className="absolute inset-x-0 top-[calc(100%+0.25rem)] z-50 grid gap-0.5 rounded-md border border-line bg-surface p-1 shadow-lg">
        <ul className="grid gap-0.5 border-b border-b-line pb-1" role="list">
          {organizations.map((org) => (
            <li key={org.id}>
              <button
                type="button"
                className="flex h-control-sm w-full cursor-pointer items-center justify-between gap-2 rounded-sm border-0 bg-transparent px-2 py-0 text-left text-sm text-fg-2 no-underline hover:not-disabled:bg-surface-2 hover:not-disabled:text-fg aria-current:text-fg"
                aria-current={org.id === activeId ? "true" : undefined}
                disabled={busy !== null}
                onClick={() => switchTo(org.id)}
              >
                <span className="truncate">{org.name}</span>
                {busy === org.id ? <span className="spinner" aria-hidden="true" /> : org.id === activeId && <CheckIcon />}
              </button>
            </li>
          ))}
        </ul>
        <Link href="/organizations" className="flex h-control-sm w-full cursor-pointer items-center justify-between gap-2 rounded-sm bg-transparent px-2 text-left text-sm text-fg-2 no-underline hover:not-disabled:bg-surface-2 hover:not-disabled:text-fg aria-current:text-fg">
          Create or join an organization
        </Link>
      </div>
    </details>
  );
}
