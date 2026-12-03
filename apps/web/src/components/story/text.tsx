// Text pieces the landing, log-in and sign-up stories share.

import { Fragment } from "react";

/** Bold the **matches** in an MCP search snippet. */
export function Snippet({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}

/** Parts joined with " · ", breaking only between them. */
export function Dotted({ parts }: { parts: string[] }) {
  return parts.map((part, i) =>
    i < parts.length - 1 ? (
      <Fragment key={part}>
        <span>{part} ·</span>{" "}
      </Fragment>
    ) : (
      <span key={part}>{part}</span>
    ),
  );
}
