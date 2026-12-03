"use client";

import { useEffect } from "react";
import { CheckCircleIcon, XIcon } from "../icons.tsx";
import type { ToastState } from "./store.tsx";

/** One message at a time, bottom center, with Undo when the change can be taken back. */
export function Toast({ toast, onDone }: { toast: ToastState | null; onDone: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [toast, onDone]);

  if (!toast) return null;
  return (
    <div className="fixed bottom-6 left-1/2 z-60 flex h-control-lg max-w-[calc(100%-2rem)] transform-[translateX(-50%)] animate-[toast-in_280ms_var(--ease-out)] items-center gap-3 rounded-lg border border-line-strong bg-surface-2 pr-2 pl-4 text-sm text-fg shadow-lg" role="status" key={toast.id}>
      <CheckCircleIcon className="icon text-fg-2" />
      <span>{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          className="h-control-sm cursor-pointer rounded-md border border-line-strong bg-transparent px-3 py-0 font-medium text-inherit transition-[background-color] hover:bg-surface-3"
          onClick={() => {
            toast.undo!();
            onDone();
          }}
        >
          Undo
        </button>
      )}
      <button type="button" className="grid size-control-sm cursor-pointer place-items-center rounded-md border-0 bg-transparent text-fg-3 hover:text-fg" onClick={onDone} aria-label="Dismiss message">
        <XIcon />
      </button>
    </div>
  );
}
