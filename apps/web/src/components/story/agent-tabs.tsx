"use client";

// "Works in your agent": one tab per agent. Each shows the agent calling the
// MCP server's `search` tool (apps/mcp, EMBER-79 prototype) and the hits it
// gets back from the preview data, plus the command that adds the server.

import { useState, type KeyboardEvent } from "react";
import { ClaudeLogo, CodexLogo, CursorLogo } from "../logos/index.ts";
import { SourceLogo } from "../brand.tsx";
import type { SearchHit } from "./data.ts";
import { Snippet } from "./text.tsx";

const DB = "postgresql://…";

const AGENTS = [
  {
    id: "claude",
    name: "Claude Code",
    Logo: ClaudeLogo,
    prompt: ">",
    call: "ember - search (MCP)",
    config: `claude mcp add ember \\
  -e DATABASE_URL='${DB}' \\
  -e PYTHONPATH="$PWD/apps/mcp" \\
  -- "$PWD/.venv/bin/python" -m ember_mcp`,
  },
  {
    id: "codex",
    name: "Codex",
    Logo: CodexLogo,
    prompt: "›",
    call: "Called ember.search",
    config: `codex mcp add ember \\
  --env DATABASE_URL='${DB}' \\
  --env PYTHONPATH="$PWD/apps/mcp" \\
  -- "$PWD/.venv/bin/python" -m ember_mcp`,
  },
  {
    id: "cursor",
    name: "Cursor",
    Logo: CursorLogo,
    prompt: "",
    call: "Ran MCP tool search",
    config: `// .cursor/mcp.json
{
  "mcpServers": {
    "ember": {
      "command": ".venv/bin/python",
      "args": ["-m", "ember_mcp"],
      "env": { "DATABASE_URL": "${DB}", "PYTHONPATH": "apps/mcp" }
    }
  }
}`,
  },
] as const;

export function AgentTabs({ question, hits }: { question: string; hits: SearchHit[] }) {
  const [active, setActive] = useState(0);
  const agent = AGENTS[active];

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (active + (e.key === "ArrowRight" ? 1 : AGENTS.length - 1)) % AGENTS.length;
    setActive(next);
    document.getElementById(`agent-tab-${AGENTS[next].id}`)?.focus();
  };

  return (
    <div className="grid gap-3">
      <div className="inline-flex gap-0.5 justify-self-start rounded-button border border-line p-0.5" role="tablist" aria-label="Agent" onKeyDown={onKey}>
        {AGENTS.map((a, i) => (
          <button
            key={a.id}
            id={`agent-tab-${a.id}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls="agent-panel"
            tabIndex={i === active ? 0 : -1}
            className="inline-flex h-control-sm cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-3 py-0 text-sm text-fg-2 transition-[background-color,color] hover:text-fg aria-selected:bg-surface-3 aria-selected:text-fg"
            onClick={() => setActive(i)}
          >
            <a.Logo size={14} />
            {a.name}
          </button>
        ))}
      </div>
      <div id="agent-panel" role="tabpanel" aria-labelledby={`agent-tab-${agent.id}`} className="grid animate-[fade-in_280ms_var(--ease-out)] overflow-hidden rounded-lg border border-line bg-surface" data-agent={agent.id} key={agent.id}>
        <div className="grid gap-3 p-5 text-sm">
          <p className="text-fg in-data-[agent=cursor]:justify-self-end in-data-[agent=cursor]:rounded-button in-data-[agent=cursor]:border in-data-[agent=cursor]:border-line in-data-[agent=cursor]:bg-surface-2 in-data-[agent=cursor]:px-3 in-data-[agent=cursor]:py-2">
            {agent.prompt && <span className="mr-2 font-mono text-fg-3">{agent.prompt}</span>}
            What do we have on saved cards?
          </p>
          <p className="flex items-baseline gap-2 text-fg">
            <span className="mt-[0.5em] size-1.5 flex-none self-start rounded-[50%] bg-fg-3 in-data-[agent=claude]:bg-[#d97757]" />
            <code>
              {agent.call}
              <span className="text-fg-3">
                (question: &quot;{question}&quot;, k: {hits.length})
              </span>
            </code>
          </p>
          <ol className="ml-4 grid gap-3 border-l border-l-line pl-4">
            {hits.map((h) => (
              <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3" key={h.object_id}>
                <SourceLogo source={h.source} size={14} />
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex gap-2 text-xs text-fg-3">
                    <code>{h.kind}</code>
                    <code className="truncate text-fg-2">{h.label}</code>
                  </span>
                  <span className="line-clamp-2 text-fg-2 [&_b]:font-medium [&_b]:text-fg">
                    <Snippet text={h.snippet} />
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <pre className="m-0 overflow-x-auto border-t border-t-line bg-bg px-5 py-4 text-xs/relaxed text-fg-2">
          <code>{agent.config}</code>
        </pre>
      </div>
    </div>
  );
}
