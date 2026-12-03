// The signed-in app: sidebar on wide screens, top bar on narrow ones.
// Every page under (app) needs a user who has finished onboarding, and works in
// one organization (EMBER-124), their personal workspace at least (EMBER-165);
// the sidebar shows which one and switches.

import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "../../components/avatar.tsx";
import { SourceLogo, Wordmark } from "../../components/brand.tsx";
import { NavLinks, SignOutButton } from "../../components/nav.tsx";
import { OrgSwitcher } from "../../components/org-switcher.tsx";
import { PreviewProvider } from "../../components/preview/store.tsx";
import { requireOrganization } from "../../lib/session.ts";
import { sourceInfo } from "../../lib/sources.ts";
import { loadPreviewWorkspace } from "../../lib/workspace/load.ts";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireOrganization();
  const { workspace, now } = loadPreviewWorkspace(user.sources);
  return (
    <PreviewProvider snapshot={workspace} serverNow={now} me={{ id: user.id, name: user.name, email: user.email }}>
      <div className="grid min-h-screen grid-cols-[var(--spacing-sidebar)_minmax(0,1fr)] max-860:grid-cols-1">
        <aside className="sticky top-0 flex h-screen flex-col gap-4 border-r border-r-line bg-surface px-3 pt-4 pb-3 max-860:sticky max-860:z-20 max-860:h-topbar max-860:flex-row max-860:items-center max-860:gap-3 max-860:border-r-0 max-860:border-b max-860:border-b-line max-860:px-4 max-860:py-0">
          <Link href="/dashboard" className="inline-flex self-start rounded-sm px-2 py-1 text-fg no-underline" aria-label="Ember home">
            <Wordmark size={20} />
          </Link>

          <div className="min-w-0 max-860:hidden">
            <OrgSwitcher
              organizations={user.memberships.map(({ id, name, slug, personal }) => ({ id, name, slug, personal }))}
              activeId={user.organization.id}
            />
          </div>

          <NavLinks className="grid gap-0.5 max-860:ml-auto max-860:flex max-860:gap-1" linkClassName={"flex h-control-sm items-center gap-2 rounded-sm px-2 py-0 text-sm text-fg-2 no-underline transition-[background-color,color] hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-surface-3 aria-[current=page]:text-fg max-860:h-control max-860:px-3 max-860:py-0 max-860:[&_span]:hidden [&_svg]:text-fg-3 aria-[current=page]:[&_svg]:text-fg"} />

          <div className="grid gap-0.5 border-t border-t-line pt-3 max-860:hidden">
            <Link href="/settings#sources" className="px-2 pb-1 text-xs text-fg-3 no-underline hover:text-fg">
              Sources
            </Link>
            {user.sources.map((id) => (
              <Link key={id} href="/settings#sources" className="flex h-control-sm items-center gap-2 rounded-sm px-2 text-sm text-fg-2 no-underline transition-[background-color,color] hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-surface-3 aria-[current=page]:text-fg max-860:h-control max-860:px-3 max-860:py-0 max-860:[&_span]:hidden [&_svg]:text-fg-3 aria-[current=page]:[&_svg]:text-fg">
                <SourceLogo source={id} size={14} />
                <span className="max-860:hidden">{sourceInfo(id).name}</span>
              </Link>
            ))}
          </div>

          <div className="mt-auto grid gap-2 border-t border-t-line pt-3 max-860:hidden">
            <div className="flex min-w-0 items-center gap-2 px-1 text-sm" title={user.email}>
              <Avatar name={user.name} />
              <span className="truncate">{user.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <SignOutButton className="btn btn-ghost btn-sm px-2 py-0" />
            </div>
          </div>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </PreviewProvider>
  );
}
