// From a graph node id back to the record it was built from, so the detail
// views can show the full item and offer the actions that fit it.

import type { Decision, Model } from "./model.ts";
import type { Channel, Issue, Person, Repository, SlackMessage } from "./types.ts";

export type Located =
  | { type: "issue" | "comment"; issue: Issue }
  | { type: "pr"; id: string }
  | { type: "message"; message: SlackMessage }
  | { type: "thread"; root: SlackMessage }
  | { type: "channel"; channel: Channel }
  | { type: "repo"; repo: Repository }
  | { type: "project" }
  | { type: "person"; person: Person }
  | { type: "decision"; decision: Decision }
  | { type: "module"; repo: string; path: string };

export function locate(model: Model, id: string): Located | null {
  const [kind, source, ...rest] = id.split(":");
  const key = rest.join(":");
  const issue = kind === "workitem" ? model.issues.get(key) : [...model.issues.values()].find((i) => i.comments?.some((c) => c.id === key));
  const message = model.messages.get(key);
  const person = kind === "person" ? model.people.get(source) : model.byAccount[source as "github" | "jira" | "slack"]?.get(key);
  const channel = model.ws.slack?.channels.find((c) => c.id === key);
  const repo = model.ws.github?.repositories.find((r) => r.name === key);
  const decision = model.decisions.find((d) => d.ts === key);
  switch (kind) {
    case "workitem":
      return issue ? { type: "issue", issue } : null;
    case "change":
      return model.changes.has(key) ? { type: "pr", id: key } : null;
    case "message":
      if (source === "slack") return message ? { type: "message", message } : null;
      return issue ? { type: "comment", issue } : null;
    case "conversation":
      return message ? { type: "thread", root: message } : null;
    case "container":
      if (source === "slack") return channel ? { type: "channel", channel } : null;
      if (source === "github") return repo ? { type: "repo", repo } : null;
      return model.ws.jira?.project.key === key ? { type: "project" } : null;
    case "person":
    case "identity":
      return person ? { type: "person", person } : null;
    case "decision":
      return decision ? { type: "decision", decision } : null;
    case "module":
      return { type: "module", repo: key.slice(0, key.indexOf("/")), path: key.slice(key.indexOf("/") + 1) };
    default:
      return null;
  }
}
