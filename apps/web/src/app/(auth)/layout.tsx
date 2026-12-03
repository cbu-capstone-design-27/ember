// Log-in and sign-up: the fire panel on one side, the form on the other.
// Above the fire, the panel tells the story with the preview workspace's own
// records (components/story).

import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "../../components/brand.tsx";
import { connectStory, driftStory } from "../../components/story/data.ts";
import { Embers } from "../../components/story/embers.tsx";
import { AuthStory } from "./auth-story.tsx";
import { Flame } from "./flame.tsx";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-[minmax(380px,1fr)_minmax(0,1fr)] max-900:grid-cols-1">
      <section className="relative flex flex-col overflow-hidden border-r border-r-line bg-bg px-8 py-6 text-fg max-900:hidden" aria-hidden="true">
        <Flame />
        <Embers fire={0.32} />
        <Link href="/" className="relative z-1 self-start text-fg no-underline" tabIndex={-1}>
          <Wordmark size={22} />
        </Link>
        <div className="relative z-1 grid flex-1 place-items-center px-4 pt-8 pb-[30vh]">
          <AuthStory drift={driftStory()} connect={connectStory()} />
        </div>
      </section>

      <section className="relative flex flex-col px-6 pt-4 pb-8 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:bottom-[50%] before:bg-[linear-gradient(var(--color-grid-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-grid-line)_1px,transparent_1px)] before:mask-[radial-gradient(80%_100%_at_50%_0%,#000_20%,transparent_100%)] before:bg-size-[3rem_3rem] before:content-[''] max-900:px-5 max-900:pt-3 max-900:pb-8 [&>*]:relative">
        <div className="flex min-h-control-lg items-center">
          <Link href="/" className="mr-auto hidden text-fg no-underline max-900:inline-flex" aria-label="Ember home">
            <Wordmark size={20} />
          </Link>
        </div>
        <div className="m-auto w-full max-w-88 py-8">{children}</div>
        <p className="flex justify-center gap-4 text-xs text-fg-3">
          <Link className="text-inherit no-underline hover:text-fg" href="/">Ember</Link>
          <span>Apache-2.0</span>
        </p>
      </section>
    </div>
  );
}
