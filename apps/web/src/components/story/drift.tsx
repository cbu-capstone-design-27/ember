"use client";

// The drift, step by step, from the preview workspace's CHK-131: Slack says
// it's done, the PR merged, Jira still says In Development. Ember links the
// three and raises the flag. The cards sit on a grid and <Links> joins them
// edge to edge.

import { SourceLogo } from "../brand.tsx";
import type { Drift, DriftCard } from "./data.ts";
import { useStory } from "./in-view.tsx";
import { Links } from "./links.tsx";

const slot = "transform-[translateY(0.5rem)] opacity-0 transition-[opacity,transform] duration-600 data-[on=true]:transform-none data-[on=true]:opacity-100";

// Step durations in ms: empty, Slack, GitHub, Jira, the links, then the flag (held).
const STEPS = [700, 1100, 1100, 1200, 1300, 5200];

function Card({ card, hot }: { card: DriftCard; hot?: boolean }) {
  return (
    <div className="grid content-start gap-1.5 rounded-button border border-line bg-surface p-3 shadow-lg transition-[border-color] duration-700 data-[hot=true]:border-accent-border" data-hot={hot}>
      <div className="flex items-center gap-2 text-xs text-fg">
        <SourceLogo source={card.source} size={14} />
        <code className="max-760:min-w-0 max-760:truncate">{card.where}</code>
        <code className="ml-auto text-fg-3 max-760:hidden max-760:min-w-0 max-760:truncate">{card.when}</code>
      </div>
      <p className="line-clamp-2 text-sm/snug text-fg-2">
        {card.who && <b className="font-medium text-fg">{card.who} </b>}
        {card.text}
      </p>
      {card.state && <span className="inline-flex h-5 items-center justify-self-start rounded-sm border border-line px-2 text-xs text-fg-2 transition-[color,border-color] duration-700 in-data-[hot=true]:border-accent-border in-data-[hot=true]:text-accent-text">{card.state}</span>}
    </div>
  );
}

export function DriftStory({ drift }: { drift: Drift }) {
  const { ref, shown } = useStory(STEPS);
  return (
    <div ref={ref} className="relative grid w-full max-w-measure gap-8" aria-hidden="true">
      <div className="grid grid-cols-2 gap-4">
        <div className={`grid ${slot}`} data-on={shown >= 1} data-node="slack">
          <Card card={drift.cards.slack} />
        </div>
        <div className={`grid ${slot}`} data-on={shown >= 2} data-node="github">
          <Card card={drift.cards.github} />
        </div>
      </div>
      <div className={slot} data-on={shown >= 3} data-node="jira">
        <Card card={drift.cards.jira} hot={shown >= 4} />
      </div>
      <div className={slot} data-on={shown >= 5} data-node="flag">
        <div className="grid gap-2 rounded-button border border-accent-border px-4 py-3 shadow-lg [background:color-mix(in_srgb,var(--color-accent)_8%,var(--color-surface))]">
          <p className="text-sm font-medium text-fg">{drift.flag}</p>
          <span className="text-xs text-accent-text">{drift.action}</span>
        </div>
      </div>
      <Links
        links={[
          { from: "slack", to: "jira", on: shown >= 4 },
          { from: "github", to: "jira", on: shown >= 4 },
          { from: "jira", to: "flag", on: shown >= 5, hot: true },
        ]}
      />
    </div>
  );
}
