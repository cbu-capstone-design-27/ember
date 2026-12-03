"use client";

// Everything about one item (ticket, pull request, message, thread, channel,
// person, decision, ...) with the actions that fit it, in the graph's side
// panel. Links between items call onOpen.

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Avatar } from "../avatar.tsx";
import { SourceLogo } from "../brand.tsx";
import { CheckIcon, FlagIcon, XIcon } from "../icons.tsx";
import { TYPE_COLOR, TYPE_ICON } from "../node-style.ts";
import { slackPermalink } from "../../lib/workspace/edits.ts";
import { NODE_TYPES } from "../../lib/workspace/graph.ts";
import type { Insight } from "../../lib/workspace/insights.ts";
import { locate } from "../../lib/workspace/locate.ts";
import { changeId, contextRefs, mentionsOf, nodeId, personName, stageOf } from "../../lib/workspace/model.ts";
import { plainSlackText } from "../../lib/workspace/text.ts";
import { ago, stamp } from "../../lib/workspace/time.ts";
import type { SlackMessage } from "../../lib/workspace/types.ts";
import { usePreview } from "./store.tsx";

const details = "flex flex-col gap-5 [&>*]:flex-none";
const rowText = "grid min-w-0 flex-1 leading-snug";
const rowSecondary = "truncate text-xs text-fg-3";
const bubbleHead = "flex items-baseline gap-2 text-sm";
const bubbleText = "text-sm wrap-anywhere text-fg-2";
const controls = "flex flex-wrap items-end gap-2";

type Open = (id: string) => void;

export function ItemDetails({ id, onOpen }: { id: string; onOpen: Open }) {
  const { model, nodes, insights } = usePreview();
  const node = nodes.get(id);
  const located = useMemo(() => locate(model, id), [model, id]);
  const related = useMemo(() => insights.filter((i) => i.subject === id || i.evidence.some((e) => e.nodeId === id)), [insights, id]);

  if (!node) {
    return (
      <div className={details}>
        <p className="muted">This item isn&apos;t in your sources any more.</p>
      </div>
    );
  }
  const Icon = TYPE_ICON[node.type];

  return (
    <div className={details}>
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-2 [&_svg]:size-3.5 [&_svg]:text-(--c)" style={{ ["--c" as string]: TYPE_COLOR[node.type] }}>
          <Icon /> {NODE_TYPES[node.type].label}
        </span>
        {node.source && <SourceLogo source={node.source} size={16} />}
        {node.subgraph && <code className="ml-auto text-2xs text-fg-3">{node.subgraph}</code>}
      </div>
      <h2 className="-mt-2 text-xl/tight font-medium tracking-heading">{node.title}</h2>
      <p className="-mt-3 text-sm text-fg-2">{node.subtitle}</p>

      {related.map((insight) => (
        <InsightCallout key={insight.id} insight={insight} />
      ))}

      {node.body && located?.type !== "message" && located?.type !== "thread" && <p className="rounded-button border border-line bg-bg p-3 text-sm/relaxed text-fg-2">{node.body}</p>}

      {located?.type === "issue" && <IssueSection issueKey={located.issue.key} onOpen={onOpen} />}
      {located?.type === "pr" && <ChangeSection id={located.id} onOpen={onOpen} />}
      {(located?.type === "message" || located?.type === "thread") && (
        <ThreadSection message={located.type === "message" ? located.message : located.root} current={id} onOpen={onOpen} />
      )}
      {located?.type === "comment" && (
        <Rows title="On ticket" ids={[nodeId.issue(located.issue.key)]} onOpen={onOpen} />
      )}
      {located?.type === "channel" && <ChannelSection channelId={located.channel.id} onOpen={onOpen} />}
      {located?.type === "repo" && (
        <Rows
          title="Pull requests"
          ids={[...model.changes.values()]
            .filter((p) => p.repo === located.repo.name)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .map((p) => nodeId.change(changeId(p)))}
          onOpen={onOpen}
        />
      )}
      {located?.type === "project" && (
        <Rows
          title="Issues"
          ids={[...model.issues.values()]
            .filter((i) => i.type !== "Epic")
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .map((i) => nodeId.issue(i.key))}
          onOpen={onOpen}
        />
      )}
      {located?.type === "person" && <PersonSection personId={located.person.id} onOpen={onOpen} />}
      {located?.type === "decision" && <DecisionSection ts={located.decision.ts} onOpen={onOpen} />}
      {located?.type === "module" && (
        <Rows
          title="Changes that touch it"
          ids={[...model.changes.values()]
            .filter((p) => p.repo === located.repo && p.paths.includes(located.path))
            .map((p) => nodeId.change(changeId(p)))}
          onOpen={onOpen}
        />
      )}

      {node.fields.length > 0 && (
        <dl className="m-0 overflow-hidden rounded-button border border-line">
          {node.fields.map((f) => (
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 px-3 py-2 text-sm not-first:border-t not-first:border-t-line" key={f.label}>
              <dt className="text-fg-3">{f.label}</dt>
              <dd className="m-0 wrap-anywhere">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <Connections id={id} onOpen={onOpen} />

      <div className="flex flex-wrap items-center gap-3 border-t border-t-line pt-4">
        <span className="text-xs text-fg-3">Preview data. Changes stay in this browser.</span>
      </div>
    </div>
  );
}

// --- pieces ------------------------------------------------------------------

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium">
          {title} {count !== undefined && <span className="subtle ml-1 font-mono text-xs font-normal">{count}</span>}
        </h3>
      </div>
      <div className="grid overflow-hidden rounded-button border border-line bg-bg [&>*+*]:border-t [&>*+*]:border-t-line">{children}</div>
    </section>
  );
}

/** A clickable line for any item, styled by its node type. */
function Row({ id, onOpen, secondary, meta }: { id: string; onOpen: Open; secondary?: string; meta?: string }) {
  const { nodes } = usePreview();
  const node = nodes.get(id);
  if (!node) return null;
  return (
    <button type="button" className="flex w-full cursor-pointer items-center gap-3 border-0! bg-transparent px-3 py-2 text-left text-fg transition-[background-color] hover:bg-surface-2 focus-visible:-outline-offset-2" onClick={() => onOpen(id)}>
      <span className="size-1.5 flex-none rounded-[50%]" style={{ background: TYPE_COLOR[node.type] }} />
      <span className={rowText}>
        <span className="truncate text-sm">{node.type === "Message" ? node.body ?? node.title : node.title}</span>
        <span className={rowSecondary}>{secondary ?? node.subtitle}</span>
      </span>
      {meta && <span className="flex-none font-mono text-2xs text-fg-3">{meta}</span>}
    </button>
  );
}

function Rows({ title, count, ids, onOpen }: { title: string; count?: number; ids: string[]; onOpen: Open }) {
  return (
    <Section title={title} count={count}>
      {ids.map((id) => (
        <Row key={id} id={id} onOpen={onOpen} />
      ))}
    </Section>
  );
}

function InsightCallout({ insight }: { insight: Insight }) {
  const { apply, dismiss } = usePreview();
  return (
    <div className="grid gap-1.5 rounded-button border border-line-strong bg-bg p-4 data-[severity=high]:border-accent-border" data-severity={insight.severity}>
      <p className="font-medium">{insight.title}</p>
      <p className="text-sm text-fg-2">{insight.summary}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {insight.actions.map((a) => (
          <button key={a.label} type="button" className="btn btn-secondary btn-sm" onClick={() => apply(a.edit, a.done)}>
            {a.label}
          </button>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dismiss(insight)}>
          Dismiss
        </button>
      </div>
    </div>
  );
}

function Composer({ placeholder, button, onSend }: { placeholder: string; button: string; onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <form className="grid gap-2 p-3" onSubmit={submit}>
      <textarea
        className="input h-auto min-h-16 resize-y px-3 py-2 leading-normal"
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
        }}
      />
      <button type="submit" className="btn btn-secondary btn-sm justify-self-end" disabled={!text.trim()}>
        {button}
      </button>
    </form>
  );
}

function MessageBubble({ message, current, onOpen }: { message: SlackMessage; current?: boolean; onOpen: Open }) {
  const { model, now } = usePreview();
  const name = personName(model, "slack", message.user);
  const text = plainSlackText(message.text, (uid) => model.byAccount.slack.get(uid)?.name);
  return (
    <button type="button" className="flex w-full cursor-pointer gap-3 border-0! bg-transparent p-3 text-left text-fg transition-[background-color] hover:bg-surface-2 focus-visible:-outline-offset-2 data-[current=true]:bg-surface-3" data-current={current} onClick={() => onOpen(nodeId.message(message.ts))}>
      <Avatar name={name} size="sm" />
      <span className="grid min-w-0 gap-0.5">
        <span className={bubbleHead}>
          <b className="font-medium">{name}</b>
          <time className="subtle font-mono text-2xs" title={stamp(message.at)}>
            {ago(message.at, now)}
          </time>
        </span>
        <span className={bubbleText}>{text}</span>
        {message.reactions && (
          <span className="mt-1 flex gap-1.5 font-mono text-2xs text-fg-3">
            {message.reactions.map((r) => (
              <span className="rounded-sm border border-line px-1.5" key={r.name}>
                :{r.name}: {r.count}
              </span>
            ))}
          </span>
        )}
      </span>
    </button>
  );
}

// --- per type ------------------------------------------------------------------

function workflow(model: ReturnType<typeof usePreview>["model"]): string[] {
  const names = new Set<string>();
  for (const i of model.issues.values()) {
    names.add(i.status);
    for (const h of i.history) {
      names.add(h.from);
      names.add(h.to);
    }
  }
  const order = { todo: 0, in_progress: 1, in_review: 2, done: 3 };
  return [...names].sort((a, b) => order[stageOf(a)] - order[stageOf(b)] || a.localeCompare(b));
}

function IssueSection({ issueKey, onOpen }: { issueKey: string; onOpen: Open }) {
  const { model, apply, now } = usePreview();
  const issue = model.issues.get(issueKey)!;
  const statuses = useMemo(() => workflow(model), [model]);
  const prs = model.issueChanges.get(issue.key) ?? [];
  const children = [...model.issues.values()].filter((i) => i.epic === issue.key);
  const mentions = [...model.messages.values()]
    .filter((m) => contextRefs(model, m).issues.includes(issue.key))
    .sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className={controls}>
        <label className="grid gap-1 text-xs text-fg-2">
          <span>Status</span>
          <select
            className="input h-control-sm rounded-md px-2 py-0 text-sm"
            value={issue.status}
            onChange={(e) => apply({ kind: "issue_status", key: issue.key, to: e.target.value }, `Moved ${issue.key} to ${e.target.value}`)}
          >
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`btn btn-sm ${issue.flagged ? "btn-primary" : "btn-secondary"}`}
          aria-pressed={!!issue.flagged}
          onClick={() =>
            apply(
              { kind: "issue_flag", key: issue.key, flagged: !issue.flagged },
              issue.flagged ? `Removed the flag from ${issue.key}` : `Flagged ${issue.key} as blocked`,
            )
          }
        >
          <FlagIcon /> {issue.flagged ? "Flagged as blocked" : "Flag as blocked"}
        </button>
      </div>

      {children.length > 0 && <Rows title="Issues in this epic" count={children.length} ids={children.map((c) => nodeId.issue(c.key))} onOpen={onOpen} />}

      <Section title="Pull requests" count={prs.length}>
        {prs.length ? prs.map((p) => <Row key={p} id={nodeId.change(p)} onOpen={onOpen} />) : <p className="p-3 text-sm text-fg-3">No pull request names {issue.key}.</p>}
      </Section>

      {mentions.length > 0 && (
        <Section title="Discussed in Slack" count={mentions.length}>
          {mentions.slice(0, 6).map((m) => (
            <MessageBubble key={m.ts} message={m} onOpen={onOpen} />
          ))}
        </Section>
      )}

      <Section title="Comments" count={issue.comments?.length ?? 0}>
        {(issue.comments ?? []).map((c) => (
          <div key={c.id} className="flex gap-3 p-3">
            <Avatar name={personName(model, "jira", c.author)} size="sm" />
            <div>
              <p className={bubbleHead}>
                <b className="font-medium">{personName(model, "jira", c.author)}</b>
                <time className="subtle font-mono text-2xs" title={stamp(c.at)}>
                  {ago(c.at, now)}
                </time>
              </p>
              <p className={bubbleText}>{c.body}</p>
            </div>
          </div>
        ))}
        <Composer placeholder={`Comment on ${issue.key}…`} button="Comment" onSend={(body) => apply({ kind: "issue_comment", key: issue.key, body }, `Commented on ${issue.key}`)} />
      </Section>
    </>
  );
}

function ChangeSection({ id, onOpen }: { id: string; onOpen: Open }) {
  const { model, apply, now } = usePreview();
  const pr = model.changes.get(id)!;
  const tickets = model.changeIssues.get(id) ?? [];
  const [linkKey, setLinkKey] = useState("");
  const candidates = [...model.issues.values()].filter((i) => i.type !== "Epic" && stageOf(i.status) !== "done");
  const mentions = mentionsOf(model, id);
  const channel = mentions[0]?.channel ?? model.ws.slack?.channels[0]?.id;
  const open = pr.state === "open" || pr.state === "draft";

  return (
    <>
      <div className={controls}>
        <span className={`badge ${pr.state === "merged" ? "badge-merged" : pr.state === "draft" ? "" : "badge-success"}`}>
          {pr.state === "merged" ? `Merged ${ago(pr.mergedAt!, now)}` : pr.state === "draft" ? "Draft" : pr.state === "closed" ? "Closed" : "Open"}
        </span>
        <span className={`badge ${pr.checks === "failing" ? "badge-danger" : pr.checks === "passing" ? "badge-success" : ""}`}>
          {pr.checks === "failing" ? <XIcon /> : pr.checks === "passing" ? <CheckIcon /> : null}
          Checks {pr.checks}
        </span>
        {open && pr.checks === "failing" && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => apply({ kind: "pr_checks", change: id, checks: "passing" }, `Checks pass on ${id} now`)}>
            Re-run checks
          </button>
        )}
      </div>

      <Section title="Reviews" count={pr.reviews.length}>
        {pr.reviews.length === 0 && <p className="p-3 text-sm text-fg-3">Nobody is reviewing yet.</p>}
        {pr.reviews.map((r) => {
          const person = model.byAccount.github.get(r.reviewer);
          const slackId = person?.accounts.slack;
          const label = { requested: "Review requested", approved: "Approved", changes_requested: "Changes requested", commented: "Commented" }[r.state];
          return (
            <div key={r.reviewer} className="flex items-center gap-3 p-3">
              <Avatar name={person?.name ?? r.reviewer} size="sm" />
              <span className={rowText}>
                <span className="truncate text-sm">{person?.name ?? r.reviewer}</span>
                <span className={rowSecondary}>
                  {label}
                  {r.at ? ` · ${ago(r.at, now)}` : ""}
                </span>
              </span>
              {r.state === "requested" && open && slackId && channel && model.byAccount.slack.has(slackId) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    apply(
                      { kind: "slack_message", channel, text: `<@${slackId}> could you review ${id} when you get a chance?` },
                      `Asked ${person!.name} to review ${id}`,
                    )
                  }
                >
                  Nudge
                </button>
              )}
            </div>
          );
        })}
      </Section>

      <Section title="Tickets" count={tickets.length}>
        {tickets.map((k) => (
          <Row key={k} id={nodeId.issue(k)} onOpen={onOpen} />
        ))}
        {tickets.length === 0 && model.ws.jira && (
          <form
            className="flex gap-2 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!linkKey) return;
              apply({ kind: "pr_title", change: id, title: `${linkKey}: ${pr.title}` }, `Linked ${id} to ${linkKey}`);
              setLinkKey("");
            }}
          >
            <select className="input h-control-sm min-w-0 flex-1 rounded-md px-2 py-0 text-sm" value={linkKey} onChange={(e) => setLinkKey(e.target.value)} aria-label="Ticket to link">
              <option value="">Link a ticket…</option>
              {candidates.map((i) => (
                <option key={i.key} value={i.key}>
                  {i.key}: {i.summary}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary btn-sm" disabled={!linkKey}>
              Link
            </button>
          </form>
        )}
      </Section>

      {mentions.length > 0 && (
        <Section title="Mentioned in Slack" count={mentions.length}>
          {mentions.map((m) => (
            <MessageBubble key={m.ts} message={m} onOpen={onOpen} />
          ))}
        </Section>
      )}
    </>
  );
}

function ThreadSection({ message, current, onOpen }: { message: SlackMessage; current: string; onOpen: Open }) {
  const { model, apply } = usePreview();
  const root = message.threadTs ? model.messages.get(message.threadTs) ?? message : message;
  const replies = model.replies.get(root.ts) ?? [];
  const refs = contextRefs(model, message);
  const channel = model.ws.slack?.channels.find((c) => c.id === root.channel);

  return (
    <>
      <Section title={replies.length ? `Thread in #${channel?.name}` : `In #${channel?.name}`} count={replies.length ? replies.length + 1 : undefined}>
        <MessageBubble message={root} current={nodeId.message(root.ts) === current || nodeId.thread(root.ts) === current} onOpen={onOpen} />
        {replies.map((r) => (
          <div key={r.ts} className="pl-6">
            <MessageBubble message={r} current={nodeId.message(r.ts) === current} onOpen={onOpen} />
          </div>
        ))}
        <Composer
          placeholder="Reply in thread…"
          button="Reply"
          onSend={(text) => apply({ kind: "slack_message", channel: root.channel, text, threadTs: root.ts }, `Replied in #${channel?.name}`)}
        />
      </Section>
      {(refs.issues.length > 0 || refs.changes.length > 0) && (
        <Rows title="About" ids={[...refs.issues.map(nodeId.issue), ...refs.changes.map(nodeId.change)]} onOpen={onOpen} />
      )}
    </>
  );
}

function ChannelSection({ channelId, onOpen }: { channelId: string; onOpen: Open }) {
  const { model, apply } = usePreview();
  const channel = model.ws.slack!.channels.find((c) => c.id === channelId)!;
  const recent = [...model.messages.values()]
    .filter((m) => m.channel === channelId && !m.threadTs)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);
  return (
    <Section title="Latest messages" count={recent.length}>
      <Composer placeholder={`Message #${channel.name}…`} button="Send" onSend={(text) => apply({ kind: "slack_message", channel: channelId, text }, `Posted in #${channel.name}`)} />
      {recent.map((m) => (
        <MessageBubble key={m.ts} message={m} onOpen={onOpen} />
      ))}
    </Section>
  );
}

function PersonSection({ personId, onOpen }: { personId: string; onOpen: Open }) {
  const { model } = usePreview();
  const person = model.people.get(personId)!;
  const { github, jira, slack } = person.accounts;
  const assigned = [...model.issues.values()].filter((i) => jira && i.assignee === jira && stageOf(i.status) !== "done");
  const prs = [...model.changes.values()].filter((p) => github && p.author === github);
  const messages = [...model.messages.values()].filter((m) => slack && m.user === slack).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <Section title="Accounts">
        <div className="flex flex-wrap gap-x-5 gap-y-2 p-3 font-mono text-xs">
          {(["github", "jira", "slack"] as const).map(
            (source) =>
              person.accounts[source] && (
                <span className="inline-flex items-center gap-1.5" key={source}>
                  <SourceLogo source={source} size={14} /> {person.accounts[source]}
                </span>
              ),
          )}
        </div>
      </Section>
      {assigned.length > 0 && <Rows title="Working on" count={assigned.length} ids={assigned.map((i) => nodeId.issue(i.key))} onOpen={onOpen} />}
      {prs.length > 0 && <Rows title="Pull requests" count={prs.length} ids={prs.map((p) => nodeId.change(changeId(p)))} onOpen={onOpen} />}
      {messages.length > 0 && (
        <Section title="Recent messages" count={messages.length}>
          {messages.slice(0, 5).map((m) => (
            <MessageBubble key={m.ts} message={m} onOpen={onOpen} />
          ))}
        </Section>
      )}
    </>
  );
}

function DecisionSection({ ts, onOpen }: { ts: string; onOpen: Open }) {
  const { model, apply, workspace } = usePreview();
  const d = model.decisions.find((x) => x.ts === ts)!;
  const m = model.messages.get(ts)!;
  const channel = model.ws.slack?.channels.find((c) => c.id === m.channel)?.name ?? m.channel;
  const unrecorded = d.issues.filter((k) => model.issues.has(k) && !d.recordedIn.some((r) => r.key === k));
  return (
    <>
      <Section title="Decided in">
        <MessageBubble message={m} onOpen={onOpen} />
      </Section>
      <Section title="Recorded on" count={d.recordedIn.length}>
        {d.recordedIn.map((r) => (
          <Row key={r.commentId} id={nodeId.issue(r.key)} onOpen={onOpen} secondary="A comment links to this decision" />
        ))}
        {unrecorded.map((k) => (
          <button
            key={k}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              apply(
                { kind: "issue_comment", key: k, body: `Decision from #${channel}: ${d.statement} ${slackPermalink(workspace, m.channel, m.ts)}` },
                `Added the decision to ${k}`,
              )
            }
          >
            Record it on {k}
          </button>
        ))}
        {d.recordedIn.length === 0 && unrecorded.length === 0 && <p className="p-3 text-sm text-fg-3">Not tied to a ticket.</p>}
      </Section>
    </>
  );
}

function Connections({ id, onOpen }: { id: string; onOpen: Open }) {
  const { adjacency, nodes } = usePreview();
  const [open, setOpen] = useState(false);
  const list = adjacency.get(id) ?? [];
  if (list.length === 0) return null;
  const groups = new Map<string, typeof list>();
  for (const c of list) {
    const k = c.out ? `${c.edge.type} →` : `← ${c.edge.type}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  return (
    <section className="grid gap-2">
      <button type="button" className="flex h-control w-full cursor-pointer items-center gap-2 rounded-button border border-line bg-transparent px-3 py-0 text-sm text-fg hover:bg-surface-2" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>All connections</span> <span className="subtle font-mono text-xs">{list.length}</span>
        <span className="ml-auto text-fg-3" aria-hidden="true">
          {open ? "−" : "+"}
        </span>
      </button>
      {open &&
        [...groups.entries()].map(([k, items]) => (
          <div key={k} className="grid overflow-hidden rounded-button border border-line [&>*+*]:border-t [&>*+*]:border-t-line">
            <p className="bg-bg px-3 py-2 font-mono text-2xs text-fg-3">{k}</p>
            {items.map((c) => (
              <Row key={c.edge.id} id={c.other} onOpen={onOpen} meta={c.edge.detail} secondary={nodes.get(c.other)?.subtitle} />
            ))}
          </div>
        ))}
    </section>
  );
}
