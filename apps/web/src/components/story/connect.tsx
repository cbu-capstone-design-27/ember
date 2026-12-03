"use client";

// The sign-up panel: GitHub, Jira and Slack link into one graph, one at a
// time, then <Links> joins each tile to the graph card.

import { EmberMark, SourceLogo } from "../brand.tsx";
import type { ConnectStory } from "./data.ts";
import { useStory } from "./in-view.tsx";
import { Links } from "./links.tsx";
import { Dotted } from "./text.tsx";

export function ConnectStoryView({ story }: { story: ConnectStory }) {
  const linked = story.sources.filter((s) => s.status === "linked");
  // Steps: empty, one per source, the links, then the graph card (held).
  const last = linked.length + 2;
  const { ref, shown } = useStory([...Array<number>(last).fill(1100), 5000]);
  return (
    <div ref={ref} className="relative grid w-full max-w-measure gap-10" style={{ ["--cols" as string]: linked.length }} aria-hidden="true">
      <div className="grid grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-4">
        {linked.map((s, i) => (
          <div key={s.id} className="grid transform-[translateY(0.5rem)] opacity-0 transition-[opacity,transform] duration-600 data-[on=true]:transform-none data-[on=true]:opacity-100" data-on={shown >= i + 1} data-node={s.id}>
            <div className="grid content-center justify-items-center gap-2 rounded-button border border-line bg-surface px-3 py-4 text-center shadow-lg [&_code_span]:whitespace-nowrap">
              <SourceLogo source={s.id} size={18} />
              <code className="text-2xs text-fg-2">
                <Dotted parts={s.detail?.split(" · ") ?? []} />
              </code>
            </div>
          </div>
        ))}
      </div>
      <div className="transform-[translateY(0.5rem)] opacity-0 transition-[opacity,transform] duration-600 data-[on=true]:transform-none data-[on=true]:opacity-100" data-on={shown >= last} data-node="hub">
        <div className="flex items-center justify-center gap-3 rounded-button border border-accent-border p-4 shadow-lg [background:color-mix(in_srgb,var(--color-accent)_6%,var(--color-surface))]">
          <EmberMark size={22} />
          <span className="grid gap-0.5">
            <b className="text-sm font-medium">One graph</b>
            <code className="text-xs text-fg-2">
              {story.tenant} · {story.nodes} nodes · {story.edges} edges
            </code>
          </span>
        </div>
      </div>
      <Links links={linked.map((s) => ({ from: s.id, to: "hub", on: shown >= linked.length + 1 }))} />
    </div>
  );
}
