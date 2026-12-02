"use client";

// The sign-up panel: GitHub, Jira and Slack link into one graph, one at a
// time, then <Links> joins each tile to the graph card.

import { EmberMark, SourceLogo } from "../brand.tsx";
import type { ConnectStory } from "./data.ts";
import { useStory } from "./in-view.tsx";
import { Links } from "./links.tsx";
import { Dotted } from "./text.tsx";
import styles from "./story.module.css";

export function ConnectStoryView({ story }: { story: ConnectStory }) {
  const linked = story.sources.filter((s) => s.status === "linked");
  // Steps: empty, one per source, the links, then the graph card (held).
  const last = linked.length + 2;
  const { ref, shown } = useStory([...Array<number>(last).fill(1100), 5000]);
  return (
    <div ref={ref} className={styles.connect} style={{ ["--cols" as string]: linked.length }} aria-hidden="true">
      <div className={styles.row}>
        {linked.map((s, i) => (
          <div key={s.id} className={styles.slot} data-on={shown >= i + 1} data-node={s.id}>
            <div className={styles.tile}>
              <SourceLogo source={s.id} size={18} />
              <code>
                <Dotted parts={s.detail?.split(" · ") ?? []} />
              </code>
            </div>
          </div>
        ))}
      </div>
      <div className={styles.slot} data-on={shown >= last} data-node="hub">
        <div className={styles.hub}>
          <EmberMark size={22} />
          <span>
            <b>One graph</b>
            <code>
              {story.tenant} · {story.nodes} nodes · {story.edges} edges
            </code>
          </span>
        </div>
      </div>
      <Links links={linked.map((s) => ({ from: s.id, to: "hub", on: shown >= linked.length + 1 }))} />
    </div>
  );
}
