// The dashboard (EMBER-125): the active organization's real records, read from
// `source_records` for its tenant (lib/source-records.ts). Nothing here changes
// anything, so it is a plain server component.
//
// "Needs attention" and "Work in flight" are not here: both need tickets linked
// to pull requests, which doesn't exist yet. The graph page still shows the
// preview workspace.

import Link from "next/link";
import { SourceLogo } from "../../../components/brand.tsx";
import { ArrowRightIcon } from "../../../components/icons.tsx";
import {
  MESSAGE_WINDOW_DAYS,
  type ActivityItem,
  type Breakdown,
  type Dashboard,
  type SourceCount,
} from "../../../lib/source-records.ts";
import { isSourceId, SOURCE_IDS, sourceInfo, type SourceId } from "../../../lib/sources.ts";
import { ago, stamp } from "../../../lib/workspace/time.ts";

const emptyPanel = "grid justify-items-start gap-4 rounded-lg border border-line bg-surface p-8";
const panel = "min-w-0 overflow-hidden rounded-lg border border-line bg-surface";
const panelHead = "flex h-control-lg items-center gap-2 border-b border-b-line px-4";
const activityRow = "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 px-4 py-2";
const activityText = "truncate text-xs text-fg-3";

/** What the page managed to read: records, a server with nowhere to read them, or a failed read. */
export type DashboardState =
  | { kind: "records"; dashboard: Dashboard }
  | { kind: "unavailable" }
  | { kind: "failed" };

function sourceName(source: string): string {
  return isSourceId(source) ? sourceInfo(source).name : source;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

export function DashboardView({
  organization,
  picked,
  state,
  now,
}: {
  organization: { name: string; tenant: string };
  /** The sources the user chose in onboarding, shown on the sources card even before they have records. */
  picked: SourceId[];
  state: DashboardState;
  now: number;
}) {
  const dashboard = state.kind === "records" ? state.dashboard : null;
  const empty = dashboard !== null && dashboard.sources.length === 0;
  return (
    <div className="mx-auto grid max-w-page gap-6 px-8 pt-8 pb-16 max-900:gap-4 max-900:px-4 max-900:pt-5 max-900:pb-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1>Dashboard</h1>
        <p className="flex h-control-sm items-center gap-3 rounded-md border border-line px-3 text-sm text-fg-2 max-900:h-auto max-900:px-3 max-900:py-2 [&>.link]:whitespace-nowrap">
          <span>
            {organization.name} · tenant <span className="mono">{organization.tenant}</span>
          </span>
        </p>
      </header>

      {state.kind === "unavailable" && <Unavailable />}
      {state.kind === "failed" && <Failed />}
      {empty && <NoRecords organization={organization.name} tenant={organization.tenant} />}
      {dashboard && !empty && (
        <>
          <Summary dashboard={dashboard} />
          <div className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-6 max-1180:grid-cols-1">
            <div className="grid min-w-0 gap-6">
              <ActivityFeed items={dashboard.activity} now={now} />
            </div>
            <div className="sticky top-6 grid min-w-0 gap-6 max-1180:static max-1180:grid-cols-2 max-900:grid-cols-1">
              <SourcesCard counts={dashboard.sources} picked={picked} now={now} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Unavailable() {
  return (
    <section className={emptyPanel}>
      <h2 className="text-xl tracking-heading">This server can't read records</h2>
      <p className="max-w-measure text-fg-2">
        Records live in Postgres, next to the ingestion pipeline. This copy of the app runs on a local SQLite file, so there is nothing to
        show. Point <span className="mono">DATABASE_URL</span> at the Postgres that ingestion writes to.
      </p>
    </section>
  );
}

function Failed() {
  return (
    <section className={emptyPanel} role="alert">
      <h2 className="text-xl tracking-heading">Couldn't read your records</h2>
      <p className="max-w-measure text-fg-2">The database didn't answer, or doesn't have the ingestion tables. Reload to try again; the details are in the server log.</p>
    </section>
  );
}

function NoRecords({ organization, tenant }: { organization: string; tenant: string }) {
  return (
    <section className={emptyPanel}>
      <h2 className="text-xl tracking-heading">No records for {organization} yet</h2>
      <p className="max-w-measure text-fg-2">
        Ember files everything a connected source sends under the tenant <span className="mono">{tenant}</span>. Nothing is filed there yet:
        connect a source, or wait for the first delivery to be processed. If your team's data is under another tenant, an Ember admin can
        link it in Settings.
      </p>
      <Link className="btn btn-primary" href="/settings#sources">
        Connect a source <ArrowRightIcon />
      </Link>
    </section>
  );
}

function breakdownText(b: Breakdown, none: string): string {
  const parts = Object.entries(b.bySource).map(([source, n]) => `${sourceName(source)} ${n}`);
  return parts.length > 0 ? parts.join(" · ") : none;
}

function Summary({ dashboard: { summary } }: { dashboard: Dashboard }) {
  const cards = [
    { label: "Open pull requests", value: summary.openPullRequests, none: "None open" },
    { label: "Open issues", value: summary.openIssues, none: "None open" },
    { label: `Messages, last ${MESSAGE_WINDOW_DAYS} days`, value: summary.messages, none: "No messages" },
  ];
  return (
    <section className="grid grid-cols-3 overflow-hidden rounded-lg border border-line bg-surface max-900:grid-cols-2" aria-label="Summary">
      {cards.map(({ label, value, none }) => (
        <div key={label} className="grid w-full cursor-default content-start gap-1 border-l border-l-line p-4 transition-[background-color] first:border-l-0 hover:bg-surface-2 max-900:nth-3:border-l-0 max-900:nth-[n+3]:border-t max-900:nth-[n+3]:border-t-line">
          <span className="flex items-center justify-between gap-2 text-sm text-fg-2">{label}</span>
          <span className="mt-1 text-2xl/none font-medium tracking-heading tabular-nums">{value.total.toLocaleString("en-US")}</span>
          <span className="text-xs text-fg-3">{breakdownText(value, none)}</span>
        </div>
      ))}
    </section>
  );
}

function SourcesCard({ counts, picked, now }: { counts: SourceCount[]; picked: SourceId[]; now: number }) {
  const bySource = new Map(counts.map((c) => [c.source, c]));
  // The catalog's order, then anything else the data holds
  const order = [...SOURCE_IDS.filter((id) => bySource.has(id) || picked.includes(id)), ...counts.map((c) => c.source).filter((s) => !isSourceId(s))];
  return (
    <section className={panel} aria-labelledby="sources-title">
      <div className={panelHead}>
        <h2 className="text-sm font-medium" id="sources-title">Your sources</h2>
        <Link className="ml-auto text-sm text-fg-2 no-underline transition-[color] hover:text-fg" href="/settings#sources">
          Manage
        </Link>
      </div>
      <ul>
        {order.map((source) => {
          const count = bySource.get(source);
          return (
            <li className="not-first:border-t not-first:border-t-line" key={source}>
              <Link href="/settings#sources" className="grid h-control-lg grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-3 px-4 text-sm no-underline transition-[background-color] hover:bg-surface-2 focus-visible:-outline-offset-2">
                {isSourceId(source) ? <SourceLogo source={source} size={18} /> : <span />}
                <span className="font-medium">{sourceName(source)}</span>
                <span className="min-w-0 truncate text-right text-xs text-fg-3">
                  {count ? (
                    <>
                      {plural(count.records, "record")} · <time dateTime={count.lastActivity.toISOString()} title={stamp(count.lastActivity.toISOString())}>{ago(count.lastActivity.toISOString(), now)}</time>
                    </>
                  ) : (
                    "No records yet"
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ActivityFeed({ items, now }: { items: ActivityItem[]; now: number }) {
  return (
    <section className={panel} aria-labelledby="activity-title">
      <div className={panelHead}>
        <h2 className="text-sm font-medium" id="activity-title">Recent activity</h2>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-fg-3">Nothing yet that Ember shows here: pull requests, issues, comments, reviews and messages.</p>
      ) : (
        <ol className="py-2">
          {items.map((item) => (
            <li key={item.id}>
              <ActivityRow item={item} now={now} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ActivityRow({ item, now }: { item: ActivityItem; now: number }) {
  const iso = item.at.toISOString();
  const meta = [item.label, item.target, item.status, item.actor].filter((part): part is string => !!part);
  const content = (
    <>
      <span className="grid place-items-center pt-0.5">{isSourceId(item.source) ? <SourceLogo source={item.source} size={14} /> : null}</span>
      <span className="grid min-w-0 gap-0.5 text-sm/snug [&_b]:font-medium [&_b]:text-fg">
        <span className="truncate font-medium text-fg">{item.title}</span>
        <span className={activityText}>{meta.join(" · ")}</span>
        {item.excerpt && <span className={activityText}>{item.excerpt}</span>}
      </span>
      <time className="pt-0.5 font-mono text-2xs whitespace-nowrap text-fg-3" dateTime={iso} title={stamp(iso)}>
        {ago(iso, now)}
      </time>
    </>
  );
  // Records come from outside Ember: the link opens in a new tab and sends no referrer
  return item.url ? (
    <a className={`${activityRow} no-underline transition-[background-color] hover:bg-surface-2 focus-visible:-outline-offset-2`} href={item.url} target="_blank" rel="noopener noreferrer" title={`Open in ${sourceName(item.source)}`}>
      {content}
    </a>
  ) : (
    <div className={`${activityRow} cursor-default`}>{content}</div>
  );
}
