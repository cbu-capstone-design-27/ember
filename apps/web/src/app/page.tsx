import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmberMark, SourceLogo, Wordmark } from "../components/brand.tsx";
import { DashboardIcon, GraphIcon, SettingsIcon } from "../components/icons.tsx";
import { ClaudeLogo, CodexLogo, CursorLogo, GitHubLogo, GitLabLogo, JiraLogo, SlackLogo } from "../components/logos/index.ts";
import { AgentTabs } from "../components/story/agent-tabs.tsx";
import { agentAsks, connectStory, driftStory, featureData, miniGraph, searchPreview } from "../components/story/data.ts";
import { DriftStory } from "../components/story/drift.tsx";
import { PauseOffscreen, WhenVisible } from "../components/story/in-view.tsx";
import { MiniGraphView } from "../components/story/mini-graph.tsx";
import { Embers } from "../components/story/embers.tsx";
import { Dotted } from "../components/story/text.tsx";
import { getCurrentUser } from "../lib/session.ts";
import { SOURCES, type SourceId } from "../lib/sources.ts";
import { findInsights, INSIGHT_KINDS } from "../lib/workspace/insights.ts";
import { loadPreviewWorkspace } from "../lib/workspace/load.ts";
import { buildModel } from "../lib/workspace/model.ts";
import { sourceSummaries, stats } from "../lib/workspace/summary.ts";
import { ago } from "../lib/workspace/time.ts";
import { Flame } from "./(auth)/flame.tsx";
import { AgentStack, Architecture, BeforeAfter, Faq, FeatureGrid, HowItWorks } from "./landing-sections.tsx";

const sectionTitle = "text-3xl/tight font-medium tracking-heading max-760:text-2xl";
const graphBar = "flex h-control items-center justify-between border-b border-b-line px-4 text-xs text-fg-3";
const footerLink = "justify-self-start text-fg-2 no-underline transition-[color] hover:text-fg";

const REPO = "https://github.com/cbu-capstone-design-27/ember";

// The sources with ingestion in the repo, and what Ember reads from each.
// Teams is left out: it is designed (docs/ingestion/teams.md) but not built.
const READS: Partial<Record<SourceId, string[]>> = {
  github: ["pull requests", "reviews", "checks"],
  gitlab: ["merge requests", "approvals", "notes"],
  jira: ["issues", "status history", "comments"],
  slack: ["channels", "threads", "decisions"],
};
const BUILT = SOURCES.filter((src) => READS[src.id]);

// The tiles that drift around the headline: [Logo, left %, top %, size rem, tilt deg, seconds].
const TILES = [
  [ClaudeLogo, 6, 24, 3.5, -8, 13],
  [GitHubLogo, 3, 58, 3, 5, 11],
  [JiraLogo, 17, 68, 3.25, -4, 15],
  [GitLabLogo, 27, 4, 2.75, 6, 12],
  [CodexLogo, 89, 10, 3.5, 7, 14],
  [SlackLogo, 93, 54, 3, -6, 12],
  [CursorLogo, 79, 70, 3.25, 4, 16],
] as const;

const PREVIEW: SourceId[] = ["github", "jira", "slack"];
const QUESTION = "saved cards";

function Cta() {
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-3">
      <Link className="btn btn-primary btn-lg" href="/signup">
        Create an account
      </Link>
      <Link className="btn btn-secondary btn-lg" href="/login">
        Log in
      </Link>
    </div>
  );
}

/** A titled section; with a `lede`, the text sits beside the content. */
function Section({ id, title, lede, children }: { id?: string; title: string; lede?: ReactNode; children: ReactNode }) {
  const heading = <h2 className={sectionTitle}>{title}</h2>;
  return (
    <section id={id} className={lede ? `mx-auto my-0 grid w-full max-w-page scroll-mt-8 gap-8 px-8 pt-32 max-760:px-5 max-760:pt-20 grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-center gap-16 max-1100:grid-cols-1 max-1100:gap-8` : "mx-auto my-0 grid w-full max-w-page scroll-mt-8 gap-8 px-8 pt-32 max-760:px-5 max-760:pt-20"}>
      {lede ? (
        <div className="grid content-center gap-5">
          {heading}
          <p className="max-w-measure text-md/relaxed text-fg-2">{lede}</p>
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect(user.sources.length ? "/dashboard" : "/onboarding");

  // Everything below is drawn from the real preview workspace.
  const { workspace, now } = loadPreviewWorkspace(PREVIEW);
  const model = buildModel(workspace);
  const insights = findInsights(model, now);
  const s = stats(model, insights);
  const summaries = sourceSummaries(model, PREVIEW);
  const graph = miniGraph();
  const features = featureData();
  const connect = connectStory();
  const hits = searchPreview(QUESTION);

  const figures = [
    { label: "Needs attention", value: s.attention, hot: insights.some((i) => i.severity === "high") },
    { label: "Open pull requests", value: s.openPullRequests },
    { label: "Tickets in flight", value: s.inFlight },
    { label: "Messages about work", value: s.linkedMessages },
  ];

  return (
    <div className="min-h-screen">
      <header className="relative z-2 mx-auto flex h-16 w-full max-w-page items-center justify-between px-8 max-760:px-5">
        <Link href="/" className="justify-self-start rounded-sm text-fg no-underline" aria-label="Ember home">
          <Wordmark size={22} />
        </Link>
        <nav className="flex items-center gap-6 max-760:gap-4" aria-label="Account">
          <Link className="text-sm text-fg-2 no-underline transition-[color] hover:text-fg max-760:hidden" href="/signup">
            Sign up
          </Link>
          <Link className="text-sm text-fg-2 no-underline transition-[color] hover:text-fg" href="/login">
            Log in
          </Link>
          <a className="inline-flex h-control items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-fg no-underline transition-[background-color,border-color] hover:border-fg-3 hover:bg-surface-2" href={REPO}>
            <GitHubLogo size={15} />
            GitHub
          </a>
        </nav>
      </header>

      <main>
        <div className="relative before:pointer-events-none before:absolute before:inset-x-0 before:-top-16 before:bottom-0 before:bg-[linear-gradient(var(--color-grid-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-grid-line)_1px,transparent_1px)] before:mask-[radial-gradient(70%_60%_at_50%_30%,#000_30%,transparent_100%)] before:bg-size-[3rem_3rem] before:bg-position-[center_top] before:content-['']">
          <PauseOffscreen className="pointer-events-none absolute top-0 left-1/2 h-152 w-[min(100%,var(--spacing-page))] transform-[translateX(-50%)] max-1100:hidden">
            {TILES.map(([Logo, left, top, size, tilt, seconds], i) => (
              <span
                key={i}
                className="absolute grid size-(--tile,3.5rem) animate-[drift-y_12s_var(--ease-in-out)_infinite_alternate] place-items-center rounded-lg border border-line-strong text-fg shadow-lg [background:linear-gradient(180deg,var(--color-surface-2),var(--color-surface))]"
                aria-hidden="true"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  ["--tile" as string]: `${size}rem`,
                  ["--tilt" as string]: `${tilt}deg`,
                  animationDuration: `${seconds}s`,
                  animationDelay: `${-i * 1.7}s`,
                }}
              >
                <Logo size={Math.round(size * 8.5)} />
              </span>
            ))}
          </PauseOffscreen>

          <section className="relative mx-auto grid max-w-272 justify-items-center gap-6 px-8 pt-24 pb-20 text-center max-760:px-5 max-760:pt-16 max-760:pb-12">
            <h1 className="text-display/tight font-medium tracking-heading text-balance">The why behind your code, for every coding agent.</h1>
            <p className="max-w-160 text-lg/relaxed text-balance text-fg-2">
              Ember turns your team&apos;s GitHub, Jira and Slack history into a knowledge graph of decisions, tickets,
              people and code, and serves it to Claude&nbsp;Code, Codex and Cursor over MCP.
            </p>
            <Cta />
          </section>

          <AgentStack asks={agentAsks()} />
        </div>

        <Section id="sources" title="Reads the tools you already use">
          <ul className="grid grid-cols-4 overflow-hidden rounded-lg border border-line bg-surface max-1100:grid-cols-2 max-760:grid-cols-1 [&_code_span]:whitespace-nowrap">
            {BUILT.map((src) => (
              <li className="grid content-start gap-3 border-l border-l-line p-5 transition-[background-color] duration-180 first:border-l-0 hover:bg-surface-2 max-1100:nth-3:border-l-0 max-1100:nth-[n+3]:border-t max-1100:nth-[n+3]:border-t-line max-760:border-t max-760:border-l-0 max-760:border-t-line max-760:first:border-t-0 max-760:nth-3:border-t max-760:nth-3:border-l-0 max-760:nth-3:border-t-line" key={src.id}>
                <SourceLogo source={src.id} size={22} />
                <span className="grid min-w-0 gap-1">
                  <span className="flex items-center gap-2 font-medium whitespace-nowrap">{src.name}</span>
                  <code className="text-xs/snug text-fg-3">
                    <Dotted parts={READS[src.id]!} />
                  </code>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="how" title="Running in three steps">
          <HowItWorks
            org={model.ws.organization.name}
            tenant={model.ws.organization.tenant}
            people={model.ws.people.map((p) => p.name)}
            sources={connect.sources.map((src) => ({ id: src.id, name: SOURCES.find((x) => x.id === src.id)!.name, status: src.status }))}
          />
        </Section>

        <Section
          id="agents"
          title="Works in your agent"
          lede={
            <>
              Ember&apos;s MCP server gives Claude Code, Codex and Cursor two read-only tools, <code>search</code> and{" "}
              <code>get_record</code>, over everything Ember has ingested.
            </>
          }
        >
          <AgentTabs question={QUESTION} hits={hits} />
        </Section>

        <Section id="features" title="Context your agent can actually use">
          <FeatureGrid data={features} hit={hits[0]} />
        </Section>

        <Section
          id="drift"
          title="Catches the drift"
          lede={
            <>
              Slack says CHK-131 is done and the pull request merged, but Jira still says In Development. Ember links the
              three records and raises the flag, with a one-click fix.
            </>
          }
        >
          <div className="grid place-items-center rounded-lg border border-line p-8 [background:radial-gradient(60%_50%_at_50%_100%,var(--color-accent-soft),transparent_70%),var(--color-surface)] max-760:p-4">
            <DriftStory drift={driftStory()} />
          </div>
        </Section>

        <div className="mx-auto mt-8 max-w-page px-8 max-760:p-0">
          {/* The dashboard, drawn from the preview workspace. Decorative here: the real one is behind sign-in. */}
          <div className="relative mx-auto max-w-none overflow-hidden rounded-lg border border-line bg-bg text-sm shadow-lg select-none max-760:mx-5 max-760:my-0" aria-hidden="true">
            <div className="flex h-control items-center gap-2 border-b border-b-line bg-surface px-4 font-medium">
              <EmberMark size={14} />
              <span>{model.ws.organization.name}</span>
              <code className="font-normal text-fg-3">/dashboard</code>
            </div>
            <div className="grid grid-cols-[13rem_minmax(0,1fr)] max-760:grid-cols-1">
              <div className="grid content-start gap-0.5 border-r border-r-line bg-surface p-3 max-760:hidden">
                {[DashboardIcon, GraphIcon, SettingsIcon].map((Icon, i) => (
                  <span key={i} className="flex h-control-sm items-center gap-2 rounded-sm px-2 text-fg-2 data-[active=true]:bg-surface-3 data-[active=true]:text-fg [&_svg]:text-fg-3" data-active={i === 0 || undefined}>
                    <Icon /> {["Dashboard", "Knowledge graph", "Settings"][i]}
                  </span>
                ))}
                <span className="mt-4 grid gap-2 border-t border-t-line px-2 pt-3 text-fg-2">
                  {summaries.map((src) => (
                    <span className="flex items-center gap-2" key={src.id}>
                      <SourceLogo source={src.id} size={13} />
                      {SOURCES.find((x) => x.id === src.id)!.name}
                    </span>
                  ))}
                </span>
              </div>
              <div className="grid content-start gap-4 p-5">
                <div className="grid grid-cols-4 rounded-button border border-line bg-surface max-760:grid-cols-2">
                  {figures.map((f) => (
                    <span className="grid grid-rows-[1fr_auto] gap-1 border-l border-l-line px-4 py-3 text-fg-2 first:border-l-0 max-760:nth-3:border-l-0 max-760:nth-[n+3]:border-t max-760:nth-[n+3]:border-t-line" key={f.label} data-hot={f.hot}>
                      <span>{f.label}</span>
                      <b className="text-xl font-medium tracking-tight text-fg tabular-nums in-data-[hot=true]:text-accent-text">{f.value}</b>
                    </span>
                  ))}
                </div>
                <ol className="rounded-button border border-line bg-surface">
                  {insights.slice(0, 6).map((i) => (
                    <li className="grid h-control-lg grid-cols-[8.5rem_minmax(0,1fr)_13rem_4rem] items-center gap-4 border-t border-t-line px-4 first:border-t-0 max-1100:grid-cols-[7.5rem_minmax(0,1fr)_4rem] max-760:grid-cols-[minmax(0,1fr)_auto]" key={i.id} data-severity={i.severity}>
                      <span className="whitespace-nowrap text-fg-3 in-data-[severity=high]:text-accent-text max-760:hidden">{INSIGHT_KINDS[i.kind].label}</span>
                      <span className="truncate">{i.title}</span>
                      <code className="overflow-hidden text-xs text-ellipsis whitespace-pre text-fg-3 max-1100:hidden">
                        {i.evidence
                          .slice(0, 2)
                          .map((e) => e.label)
                          .join("  ")}
                      </code>
                      <code className="overflow-hidden text-right text-xs text-ellipsis whitespace-pre text-fg-3">{ago(i.at, now)}</code>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>

        <Section id="graph" title="One graph under all of it">
          <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 max-1100:grid-cols-1">
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className={graphBar}>
                <code>{model.ws.organization.tenant} / CHK-131</code>
                <code>
                  {features.counts.nodes} nodes · {features.counts.edges} edges
                </code>
              </div>
              <MiniGraphView graph={graph} />
            </div>
            <div className="overflow-hidden rounded-lg border border-line bg-surface [&_li>:first-child]:mt-0.5 [&_li>:first-child]:text-fg">
              <div className={graphBar}>
                <span>Activity</span>
              </div>
              <ol className="py-2">
                {features.activity.map((a) => (
                  <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 px-4 py-2 text-sm text-fg-2 transition-[background-color] duration-180 hover:bg-surface-2" key={a.id}>
                    <SourceLogo source={a.source} size={13} />
                    <span className="min-w-0">
                      <b className="font-medium text-fg">{a.actor}</b> {a.action} <code className="text-xs whitespace-nowrap text-fg">{a.target}</code>
                    </span>
                    <code className="text-xs whitespace-nowrap text-fg-3">{a.when}</code>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </Section>

        <Section id="architecture" title="From webhook to agent">
          <Architecture />
        </Section>

        <Section title="What changes">
          <BeforeAfter />
        </Section>

        <Section id="faq" title="Questions">
          <Faq />
        </Section>
      </main>

      <section className="relative mt-32 grid min-h-measure items-start justify-items-center border-t border-b border-t-line border-b-line max-760:mt-20 max-760:min-h-112">
        <WhenVisible className="pointer-events-none absolute inset-0 [&_canvas]:h-[45%] light:[&_canvas]:mask-[linear-gradient(to_top,#000_30%,transparent_80%)] light:[&_canvas]:mix-blend-multiply light:[&_canvas]:filter-[brightness(1.55)_saturate(1.15)_drop-shadow(0_-4px_18px_rgba(249,115,22,0.22))]">
          <Flame />
        </WhenVisible>
        <Embers fire={0.45} toTop className="z-[-1]" />
        <div className="relative z-1 grid justify-items-center gap-5 px-8 pt-20 text-center max-760:pt-16">
          <h2 className={sectionTitle}>Give your agent the why.</h2>
          <p className="text-md text-fg-2">Try it on the preview workspace. Nothing to connect yet.</p>
          <Cta />
        </div>
      </section>

      <footer className="mx-auto grid w-full max-w-page grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-12 px-8 pt-12 pb-16 text-sm max-760:grid-cols-1 max-760:gap-8 max-760:px-5">
        <div className="grid content-start justify-items-start gap-5">
          <Wordmark size={20} />
        </div>
        <nav className="grid grid-cols-4 gap-8 max-760:grid-cols-2" aria-label="Footer">
          <div className="grid content-start gap-2">
            <h3 className="mb-1 text-sm font-medium">Product</h3>
            <Link className={footerLink} href="/signup">Create an account</Link>
            <Link className={footerLink} href="/login">Log in</Link>
            <Link className={footerLink} href="/device">CLI sign-in</Link>
          </div>
          <div className="grid content-start gap-2">
            <h3 className="mb-1 text-sm font-medium">Sources</h3>
            {BUILT.map((src) => (
              <a className={footerLink} key={src.id} href="#sources">
                {src.name}
              </a>
            ))}
          </div>
          <div className="grid content-start gap-2">
            <h3 className="mb-1 text-sm font-medium">Agents</h3>
            <a className={footerLink} href="#agents">Claude Code</a>
            <a className={footerLink} href="#agents">Codex</a>
            <a className={footerLink} href="#agents">Cursor</a>
          </div>
          <div className="grid content-start gap-2">
            <h3 className="mb-1 text-sm font-medium">Project</h3>
            <a className={footerLink} href={REPO}>GitHub</a>
            <a className={footerLink} href={`${REPO}/blob/main/LICENSE`}>Apache-2.0</a>
          </div>
        </nav>
      </footer>
    </div>
  );
}
