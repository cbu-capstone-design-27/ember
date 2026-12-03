// What the landing page shows of the preview workspace: figures, activity and what each source holds.

import type { SourceId } from "../sources.ts";
import type { Insight } from "./insights.ts";
import { changeId, contextRefs, personName, stageOf, type Model } from "./model.ts";

/** The landing's four figures. */
export function stats(model: Model, insights: Insight[]) {
  return {
    attention: insights.length,
    openPullRequests: [...model.changes.values()].filter((p) => p.state === "open" || p.state === "draft").length,
    inFlight: [...model.issues.values()].filter((i) => i.type !== "Epic" && ["in_progress", "in_review"].includes(stageOf(i.status))).length,
    linkedMessages: [...model.messages.values()].filter((m) => {
      const refs = contextRefs(model, m);
      return refs.issues.length > 0 || refs.changes.length > 0;
    }).length,
  };
}

export interface ActivityItem {
  id: string;
  source: SourceId;
  at: string;
  actor: string;
  /** "merged", "moved CHK-127 to In Review", "posted in #checkout-dev". */
  action: string;
  target: string;
}

/** Everything that happened across sources, newest first. */
export function activity(model: Model, limit = 14): ActivityItem[] {
  const items: ActivityItem[] = [];
  for (const pr of model.changes.values()) {
    const id = changeId(pr);
    const author = personName(model, "github", pr.author);
    items.push({ id: `pr-open:${id}`, source: "github", at: pr.createdAt, actor: author, action: pr.state === "draft" ? "opened a draft" : "opened", target: id });
    if (pr.mergedAt) items.push({ id: `pr-merge:${id}`, source: "github", at: pr.mergedAt, actor: author, action: "merged", target: id });
    for (const r of pr.reviews) {
      if (!r.at || r.state === "requested") continue;
      const verb = { approved: "approved", changes_requested: "requested changes on", commented: "reviewed" }[r.state];
      items.push({ id: `review:${id}:${r.reviewer}`, source: "github", at: r.at, actor: personName(model, "github", r.reviewer), action: verb, target: id });
    }
  }
  for (const issue of model.issues.values()) {
    for (const h of issue.history) {
      items.push({ id: `status:${issue.key}:${h.at}`, source: "jira", at: h.at, actor: personName(model, "jira", h.by), action: `moved to ${h.to}`, target: issue.key });
    }
    for (const c of issue.comments ?? []) {
      items.push({ id: `comment:${c.id}`, source: "jira", at: c.at, actor: personName(model, "jira", c.author), action: "commented on", target: issue.key });
    }
  }
  const channelName = new Map((model.ws.slack?.channels ?? []).map((c) => [c.id, c.name]));
  for (const m of model.messages.values()) {
    items.push({
      id: `msg:${m.ts}`,
      source: "slack",
      at: m.at,
      actor: personName(model, "slack", m.user),
      action: m.threadTs ? "replied in" : "posted in",
      target: `#${channelName.get(m.channel) ?? m.channel}`,
    });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export interface SourceSummary {
  id: SourceId;
  /** "3 repositories · 11 pull requests"; null when there is no data for it yet. */
  detail: string | null;
}

export function sourceSummaries(model: Model, sources: readonly SourceId[]): SourceSummary[] {
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  return sources.map((id) => {
    const { github, jira, slack } = model.ws;
    if (id === "github" && github) return { id, detail: `${plural(github.repositories.length, "repository", "repositories")} · ${plural(github.pullRequests.length, "pull request")}` };
    if (id === "jira" && jira) return { id, detail: `${jira.project.key} · ${plural(jira.issues.length, "issue")}` };
    if (id === "slack" && slack) return { id, detail: `${plural(slack.channels.length, "channel")} · ${plural(slack.messages.length, "message")}` };
    return { id, detail: null };
  });
}
