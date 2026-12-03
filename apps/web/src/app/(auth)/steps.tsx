// Where the user is in sign-up: account first, then sources (onboarding).


export function Steps({ current }: { current: 1 | 2 }) {
  return (
    <ol className="mb-6 flex items-center gap-3 text-sm text-fg-3" aria-label="Sign-up steps">
      <li className={`inline-flex items-center gap-2 ${current === 1 ? "text-fg" : ""}`} aria-current={current === 1 ? "step" : undefined}>
        <span className="font-mono text-xs">{current > 1 ? "✓" : "1"}</span> Your account
      </li>
      <li className="h-px flex-[0_0_1.5rem] bg-line-strong" aria-hidden="true" />
      <li className={`inline-flex items-center gap-2 ${current === 2 ? "text-fg" : ""}`} aria-current={current === 2 ? "step" : undefined}>
        <span className="font-mono text-xs">2</span> Your sources
      </li>
    </ol>
  );
}
