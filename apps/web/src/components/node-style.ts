// How each ontology node type looks, everywhere it's shown: the graph, the
// detail views, and lists of items.

import type { NodeType } from "../lib/workspace/graph.ts";
import {
  ContainerIcon,
  DecisionIcon,
  IdentityIcon,
  MessageIcon,
  ModuleIcon,
  PullRequestIcon,
  ThreadIcon,
  TicketIcon,
  UserIcon,
} from "./icons.tsx";

export const TYPE_COLOR: Record<NodeType, string> = {
  WorkItem: "var(--color-node-workitem)",
  Change: "var(--color-node-change)",
  Message: "var(--color-node-message)",
  Person: "var(--color-node-person)",
  Decision: "var(--color-node-decision)",
  Conversation: "var(--color-node-conversation)",
  Container: "var(--color-node-container)",
  Module: "var(--color-node-module)",
  Identity: "var(--color-node-identity)",
};

export const TYPE_ICON: Record<NodeType, typeof UserIcon> = {
  WorkItem: TicketIcon,
  Change: PullRequestIcon,
  Message: MessageIcon,
  Person: UserIcon,
  Decision: DecisionIcon,
  Conversation: ThreadIcon,
  Container: ContainerIcon,
  Module: ModuleIcon,
  Identity: IdentityIcon,
};
