// The landing page's content sections. Every artifact is drawn from the
// preview workspace or from what the repo really runs (docs/ingestion,
// services/, apps/mcp); nothing here is a mock of a feature that doesn't exist.

import type { ReactNode } from "react";
import { Avatar } from "../components/avatar.tsx";
import { EmberMark, SourceLogo } from "../components/brand.tsx";
import { ClaudeLogo, CodexLogo, CursorLogo, GitHubLogo, GitLabLogo, JiraLogo, SlackLogo } from "../components/logos/index.ts";
import type { AgentAsk, FeatureData } from "../components/story/data.ts";
import { elbow } from "../components/story/elbow.ts";
import { PauseOffscreen } from "../components/story/in-view.tsx";
import { Snippet } from "../components/story/text.tsx";
import type { SourceId } from "../lib/sources.ts";

const artBox = "grid gap-2 rounded-button border border-line bg-bg p-3";
const chip = "rounded-xs border border-line-strong px-1.5 text-fg";
const iconRow = "flex items-center gap-2 text-fg-2";
const archName = "fill-fg text-sm font-medium";
const headCell = "h-control-lg border-b border-b-line px-4 py-0 text-left font-medium not-first:border-l not-first:border-l-line not-first:text-fg";
const cell = "border-t border-t-line p-4 align-top text-fg-3 not-first:border-l not-first:border-l-line not-first:text-fg group-first:border-t-0";

const AGENT = {
  cursor: { name: "Cursor", Logo: CursorLogo },
  claude: { name: "Claude Code", Logo: ClaudeLogo },
  codex: { name: "Codex", Logo: CodexLogo },
} as const;

/** Three agents answering a teammate's "why" question with Ember's MCP `search`. */
export function AgentStack({ asks }: { asks: AgentAsk[] }) {
  return (
    <ol className="relative mx-auto grid w-[min(44rem,calc(100%-2.5rem))] gap-3" aria-label="Agents asking Ember">
      {asks.map((a, i) => {
        const { name, Logo } = AGENT[a.agent];
        return (
          <li key={a.agent} className="mr-[calc((2-var(--i))*1.5rem)] ml-[calc(var(--i)*1.5rem)] overflow-hidden rounded-lg border border-line bg-surface text-sm shadow-lg transition-[border-color,transform] duration-180 hover:transform-[translateY(-0.125rem)] hover:border-line-strong max-760:mx-0" style={{ ["--i" as string]: i }}>
            <div className="flex h-control items-center gap-2 border-b border-b-line px-4 font-medium">
              <Logo size={14} />
              <span>{name}</span>
              <code className="ml-auto text-xs font-normal text-fg-3">ember · search</code>
            </div>
            <div className="grid gap-1 px-4 pt-3 pb-4">
              <p className="text-xs text-fg-3">{a.who} asked</p>
              <p className="text-md text-fg">{a.question}</p>
              <p className="mt-2 grid gap-1.5 border-t border-t-line [border-top-style:dashed] pt-3 text-xs text-fg-2">
                <code>
                  search(&quot;{a.query}&quot;) → {a.count} {a.count === 1 ? "record" : "records"}
                </code>
                {a.top && (
                  <span className="flex min-w-0 items-center gap-2 text-fg-2 [&_b]:font-medium [&_b]:text-fg">
                    <SourceLogo source={a.top.source} size={12} />
                    <code className="flex-none whitespace-nowrap">{a.top.label}</code>
                    <span className="truncate">
                      <Snippet text={a.top.title} />
                    </span>
                  </span>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const STATUS_LABEL = { linked: "Preview data", "no preview data": "No preview data" } as const;

function Step({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) {
  return (
    <li className="row-[span_4] grid grid-rows-subgrid gap-2 rounded-lg border border-line bg-surface p-5 transition-[background-color] duration-180 hover:bg-surface-2">
      <code className="inline-grid size-control-sm place-items-center justify-self-start rounded-md border border-line-strong text-xs text-fg-2">{n}</code>
      <h3 className="text-base">{title}</h3>
      <p className="text-sm text-fg-2">{text}</p>
      {children}
    </li>
  );
}

/** Sign up, pick sources, connect an agent: the real steps, each with its artifact. */
export function HowItWorks({
  org,
  tenant,
  people,
  sources,
}: {
  org: string;
  tenant: string;
  people: string[];
  sources: Array<{ id: SourceId; name: string; status: keyof typeof STATUS_LABEL }>;
}) {
  return (
    <ol className="grid grid-cols-3 gap-x-4 gap-y-0 max-1100:grid-cols-1">
      <Step n={1} title="Create an account" text="Email and password. Until your sources connect, you explore a preview workspace.">
        <div className="mt-4 self-start rounded-button border border-line bg-bg p-3 text-sm">
          <div className="flex items-center gap-2 border-b border-b-line pb-3">
            <EmberMark size={20} />
            <span className="font-medium">{org}</span>
            <code className="ml-auto text-xs text-fg-3">{tenant}</code>
          </div>
          <div className="flex items-center pt-3 [&>span:not(:last-child)]:-mr-1 [&>span:not(:last-child)]:[box-shadow:0_0_0_2px_var(--color-bg)]">
            {people.map((p) => (
              <Avatar key={p} name={p} size="sm" />
            ))}
            <span className="ml-3 text-xs text-fg-3">{people.length} people</span>
          </div>
        </div>
      </Step>
      <Step n={2} title="Pick your sources" text="Choose the tools your team works in. The dashboard and graph read only those.">
        <ul className="mt-4 grid gap-2 self-start rounded-button border border-line bg-bg p-3 text-sm">
          {sources.map((s) => (
            <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2" key={s.id} data-status={s.status}>
              <SourceLogo source={s.id} size={16} />
              <span>{s.name}</span>
              <code className="text-2xs text-fg-3 in-data-[status=linked]:text-fg">{STATUS_LABEL[s.status]}</code>
            </li>
          ))}
        </ul>
      </Step>
      <Step n={3} title="Connect your agent" text="Add Ember's MCP server to Claude Code or Codex. It runs on stdio and only reads.">
        <pre className="mx-0 mt-4 mb-0 self-start overflow-x-auto rounded-button border border-line bg-bg p-3 text-xs/relaxed text-fg-2">
          <code>
            <span className="text-fg-3">$</span> claude mcp add ember \{"\n"}
            {"    "}-e DATABASE_URL=&apos;postgresql://…&apos; \{"\n"}
            {"    "}-- python -m ember_mcp{"\n"}
            <span className="text-fg-3">$</span> codex mcp add ember \{"\n"}
            {"    "}--env DATABASE_URL=&apos;postgresql://…&apos; \{"\n"}
            {"    "}-- python -m ember_mcp
          </code>
        </pre>
      </Step>
    </ol>
  );
}

function Feature({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <article className="row-[span_3] grid grid-rows-subgrid gap-2 bg-surface p-5 transition-[background-color] duration-180 hover:bg-surface-2">
      <div className="mb-3 grid min-h-38 content-start text-xs">{children}</div>
      <h3 className="text-base">{title}</h3>
      <p className="text-sm text-pretty text-fg-2">{text}</p>
    </article>
  );
}

/** Six features, each shown with a small real artifact instead of an icon. */
export function FeatureGrid({ data, hit }: { data: FeatureData; hit: { source: string; kind: string; object_id: string; title: string } }) {
  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line max-1100:grid-cols-2 max-760:grid-cols-1">
      <Feature title="Decisions stay with the work" text="A decision made in Slack is linked to the tickets it's about, so an agent can find why, not just what.">
        <div className={artBox}>
          <div className="flex items-center gap-2 text-fg-3">
            <SourceLogo source="slack" size={12} />
            <code>{data.decision.where}</code>
            <span className="ml-auto">{data.decision.who}</span>
          </div>
          <p className="line-clamp-3 text-sm text-pretty text-fg">{data.decision.text}</p>
          <div className="flex gap-1.5">
            {data.decision.issues.map((k) => (
              <code className={chip} key={k}>{k}</code>
            ))}
          </div>
        </div>
      </Feature>

      <Feature title="Status drift, with the evidence" text="When the ticket, the pull request and the thread disagree, Ember shows all three and the fix.">
        <ol className={artBox}>
          {data.timeline.map((t, i) => (
            <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-fg-2 data-[hot=true]:text-accent-text" key={i} data-hot={t.hot}>
              <SourceLogo source={t.source} size={12} />
              <span className="truncate">{t.text}</span>
              <code className="text-fg-3 in-data-[hot=true]:text-accent-text">{t.when}</code>
            </li>
          ))}
        </ol>
      </Feature>

      <Feature title="Search over MCP" text="Agents ask in plain words and get back the closest records by meaning, each with a snippet and a link to the source.">
        <pre className="m-0 rounded-button border border-line bg-bg p-3 text-2xs/relaxed [word-break:break-word] whitespace-pre-wrap text-fg-2">
          <code>
            {"{ "}
            <span className="text-fg">&quot;question&quot;</span>: &quot;saved cards&quot;, <span className="text-fg">&quot;k&quot;</span>: 3 {"}"}
            {"\n→ "}
            {"{ "}
            <span className="text-fg">&quot;source&quot;</span>: &quot;{hit.source}&quot;, <span className="text-fg">&quot;kind&quot;</span>: &quot;{hit.kind}&quot;,{"\n    "}
            <span className="text-fg">&quot;object_id&quot;</span>: &quot;{hit.object_id}&quot;,{"\n    "}
            <span className="text-fg">&quot;title&quot;</span>: &quot;{hit.title.replace(/\*\*/g, "")}&quot; {"}"}
          </code>
        </pre>
      </Feature>

      <Feature title="One person, every account" text="GitHub logins, Jira account ids and Slack users resolve to the same person in the graph.">
        <div className="grid gap-3 rounded-button border border-line bg-bg p-3">
          <div className="flex items-center gap-2">
            <Avatar name={data.person.name} />
            <span className="grid">
              <b className="text-sm font-medium">{data.person.name}</b>
              <span className="text-fg-3">{data.person.title}</span>
            </span>
          </div>
          <ul className="grid gap-1.5">
            {data.person.accounts.map((a) => (
              <li className={iconRow} key={a.source}>
                <SourceLogo source={a.source} size={12} />
                <code>{a.handle}</code>
              </li>
            ))}
          </ul>
        </div>
      </Feature>

      <Feature title="Two read-only tools" text="search finds records, get_record reads one in full. Neither can change anything in your tools.">
        <ul className={artBox}>
          <li className="flex items-center gap-2">
            <code className={chip}>search</code>
            <code className="text-fg-3">question, k, sources</code>
          </li>
          <li className="flex items-center gap-2">
            <code className={chip}>get_record</code>
            <code className="text-fg-3">source, object_id</code>
          </li>
          <li className="flex items-center gap-2">
            <code className={chip}>readOnlyHint: true</code>
          </li>
        </ul>
      </Feature>

      <Feature title="A subgraph per source" text="Each tool's records live in their own subgraph per tenant, with people and cross-source links between them.">
        <ul className="grid gap-1.5 rounded-button border border-line bg-bg p-3">
          {data.counts.subgraphs.map((g) => (
            <li className={iconRow} key={g}>
              <SourceLogo source={g.split("_").pop() as SourceId} size={12} />
              <code>{g}</code>
            </li>
          ))}
        </ul>
      </Feature>
    </div>
  );
}

// The architecture figure's layout, in px at 1:1. Every box in a column has
// the same height; connector coordinates sit on the quarter pixel so 1.5px
// strokes land on whole device pixels at 2x.
const ARCH = { w: 1100, h: 260, mid: 130, side: 44, stage: 64, gap: 12 };
const ARCH_SOURCES = [
  { name: "GitHub", Logo: GitHubLogo },
  { name: "GitLab", Logo: GitLabLogo },
  { name: "Jira", Logo: JiraLogo },
  { name: "Slack", Logo: SlackLogo },
];
const ARCH_AGENTS = [AGENT.claude, AGENT.codex, AGENT.cursor];
// The pipeline, from docs/ingestion/architecture.md, services/ and apps/mcp.
const ARCH_STAGES = [
  { title: "Intake", detail: "POST /webhook", x: 168, w: 148 },
  { title: "Enrich", detail: "worker per source", x: 352, w: 156 },
  { title: "Postgres + embeddings", detail: "pgvector · Qwen3", x: 544, w: 184 },
  { title: "MCP server", detail: "search · get_record", x: 764, w: 160, hot: true },
];
const SOURCE_W = 120;
const AGENT_X = 960;

/** Centres of `n` side boxes stacked around the middle line. */
function stack(n: number) {
  const top = ARCH.mid - (n * ARCH.side + (n - 1) * ARCH.gap) / 2;
  return Array.from({ length: n }, (_, i) => top + i * (ARCH.side + ARCH.gap) + ARCH.side / 2);
}

/** One side of the figure: boxes with a logo and a name. */
function ArchSide({ boxes, x, w }: { boxes: Array<{ name: string; Logo: typeof GitHubLogo }>; x: number; w: number }) {
  return stack(boxes.length).map((y, i) => {
    const { name, Logo } = boxes[i];
    return (
      <g key={name} transform={`translate(${x} ${y - ARCH.side / 2})`}>
        <rect className="fill-bg stroke-line-strong stroke-1" x={0.5} y={0.5} width={w - 1} height={ARCH.side - 1} rx={8} />
        <g transform={`translate(14 ${ARCH.side / 2 - 8})`}>
          <Logo size={16} />
        </g>
        <text className={archName} x={40} y={ARCH.side / 2 + 4.5}>
          {name}
        </text>
      </g>
    );
  });
}

/** Sources → intake → enrich → Postgres + embeddings → MCP → agents, as one SVG. */
export function Architecture() {
  const q = (v: number) => v + 0.25;
  const src = stack(ARCH_SOURCES.length);
  const agt = stack(ARCH_AGENTS.length);
  const first = ARCH_STAGES[0];
  const mcp = ARCH_STAGES[ARCH_STAGES.length - 1];
  // Each leg in pipeline order; `step` staggers the pulse from left to right.
  const legs = [
    ...src.map((y) => ({ d: elbow(q(SOURCE_W), q(y), q(first.x), q(ARCH.mid), "x"), step: 0 })),
    ...ARCH_STAGES.slice(1).map((s, i) => {
      const prev = ARCH_STAGES[i];
      return { d: elbow(q(prev.x + prev.w), q(ARCH.mid), q(s.x), q(ARCH.mid), "x"), step: i + 1 };
    }),
    ...agt.map((y) => ({ d: elbow(q(mcp.x + mcp.w), q(ARCH.mid), q(AGENT_X), q(y), "x"), step: ARCH_STAGES.length })),
  ];
  const ends = [
    ...src.map((y) => [SOURCE_W, y]),
    ...ARCH_STAGES.flatMap((s) => [
      [s.x, ARCH.mid],
      [s.x + s.w, ARCH.mid],
    ]),
    ...agt.map((y) => [AGENT_X, y]),
  ];
  return (
    <PauseOffscreen className="grid justify-items-center-safe overflow-x-auto rounded-lg border border-line bg-surface px-6 py-8 max-760:justify-items-start max-760:p-6 [&_svg]:block [&_svg]:overflow-visible">
      <svg
        width={ARCH.w}
        height={ARCH.h}
        viewBox={`0 0 ${ARCH.w} ${ARCH.h}`}
        role="img"
        aria-label="GitHub, GitLab, Jira and Slack send webhooks to intake. Enrich workers turn them into records in Postgres with embeddings. The MCP server serves search and get_record to Claude Code, Codex and Cursor."
      >
        <defs>
          <linearGradient id="arch-flow" gradientUnits="userSpaceOnUse" x1={SOURCE_W} y1="0" x2={AGENT_X} y2="0">
            <stop offset="0" className="[stop-color:var(--color-fg-3)]" />
            <stop offset="1" className="[stop-color:var(--color-accent)]" />
          </linearGradient>
        </defs>
        <ArchSide boxes={ARCH_SOURCES} x={0} w={SOURCE_W} />
        {ARCH_STAGES.map((s) => (
          <g key={s.title} transform={`translate(${s.x} ${ARCH.mid - ARCH.stage / 2})`}>
            <rect className="fill-bg stroke-line-strong stroke-1 data-[hot=true]:stroke-accent-border" data-hot={s.hot} x={0.5} y={0.5} width={s.w - 1} height={ARCH.stage - 1} rx={8} />
            <text className={archName} x={14} y={27}>
              {s.title}
            </text>
            <text className="fill-fg-2 font-mono text-2xs" x={14} y={46}>
              {s.detail}
            </text>
          </g>
        ))}
        <ArchSide boxes={ARCH_AGENTS} x={AGENT_X} w={ARCH.w - AGENT_X} />
        {legs.map((l, i) => (
          <g key={i} style={{ ["--step" as string]: l.step }}>
            <path className="animate-[arch-draw_900ms_var(--ease-out)_calc(var(--step)_*_120ms)_both] fill-none stroke-[url(#arch-flow)] stroke-[1.5] [stroke-dasharray:1] [stroke-linecap:round]" d={l.d} pathLength={1} />
            <path className="animate-[arch-pulse_3.6s_linear_calc(1200ms_+_var(--step)_*_450ms)_infinite] fill-none stroke-accent stroke-[1.5] opacity-0 [stroke-dasharray:0.18_1.2] [stroke-dashoffset:0.18] [stroke-linecap:round]" d={l.d} pathLength={1} />
          </g>
        ))}
        {ends.map(([x, y], i) => (
          <circle key={i} className="fill-[url(#arch-flow)]" cx={q(x)} cy={q(y)} r={2.5} />
        ))}
      </svg>
    </PauseOffscreen>
  );
}

const COMPARE = [
  ["Context lives in AGENTS.md files someone updates by hand.", "The graph updates from GitHub, Jira and Slack activity."],
  ["Your agent guesses why the code is the way it is.", "Your agent searches the decisions, tickets and threads behind it."],
  ["A ticket still says In Development after its PR merged.", "Ember flags the drift, with the evidence and a one-click fix."],
  ["One teammate is three accounts in three tools.", "People are matched across GitHub, Jira and Slack."],
];

export function BeforeAfter() {
  return (
    <table className="w-full table-fixed border-separate [border-spacing:0] overflow-hidden rounded-lg border border-line bg-surface text-sm">
      <thead>
        <tr>
          <th className={headCell} scope="col">Without Ember</th>
          <th className={headCell} scope="col">With Ember</th>
        </tr>
      </thead>
      <tbody>
        {COMPARE.map(([before, after]) => (
          <tr className="group" key={before}>
            <td className={cell}>{before}</td>
            <td className={cell}>{after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const FAQ = [
  [
    "What is Ember?",
    "A knowledge graph of your project's decisions, conventions, people, tickets and code, built from GitHub, Jira and Slack activity and served to AI coding tools over MCP. It replaces static context files like AGENTS.md.",
  ],
  [
    "Which tools does it read?",
    "GitHub, GitLab, Jira and Slack. In Slack, Ember reads only the channels you invite it to.",
  ],
  [
    "Which agents can use it?",
    "Any MCP client. The server's README covers Claude Code and Codex; Cursor uses the same command in its MCP config. The server is a prototype today.",
  ],
  [
    "Can it change anything in my tools?",
    "The MCP tools are read-only. On the dashboard, fixes you apply to the preview workspace are saved in your browser only.",
  ],
  [
    "Can I try it without connecting anything?",
    "Yes. Sign up and pick GitHub, Jira or Slack to explore Kestrel Labs, a made-up team, on the dashboard and the graph.",
  ],
];

export function Faq() {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {FAQ.map(([q, a]) => (
        <details className="not-first:border-t not-first:border-t-line" key={q}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium transition-[background-color] after:font-mono after:text-fg-3 after:transition-[transform] after:duration-180 after:content-['+'] hover:bg-surface-2 focus-visible:-outline-offset-2 in-open:after:transform-[rotate(45deg)] [&::-webkit-details-marker]:hidden">{q}</summary>
          <p className="max-w-160 px-5 pb-5 text-sm/relaxed text-fg-2">{a}</p>
        </details>
      ))}
    </div>
  );
}
