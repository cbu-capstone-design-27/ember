"use client";

// The grid of sources a team can connect. Used in onboarding (step 2 of
// sign-up) and in Settings; both save to user.sources.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "../lib/auth-client.ts";
import { authErrorMessage } from "../lib/auth-errors.ts";
import { SOURCES, SOURCE_IDS, type SourceId } from "../lib/sources.ts";
import { SourceLogo } from "./brand.tsx";
import { ArrowRightIcon, CheckIcon } from "./icons.tsx";
import { BusyButton, FormError } from "./ui.tsx";

export function SourceGrid({ value, onChange }: { value: SourceId[]; onChange: (next: SourceId[]) => void }) {
  const toggle = (id: SourceId) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : SOURCE_IDS.filter((s) => s === id || value.includes(s)));

  return (
    <div className="grid overflow-hidden rounded-lg border border-line bg-surface" role="group" aria-label="Sources">
      {SOURCES.map((s) => {
        const checked = value.includes(s.id);
        return (
          <label key={s.id} className="relative grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-4 p-4 transition-[background-color] select-none not-first:border-t not-first:border-t-line hover:bg-surface-2 max-600:grid-cols-[auto_minmax(0,1fr)_auto] [&:has(input:focus-visible)]:[outline:2px_solid_var(--color-accent)] [&:has(input:focus-visible)]:-outline-offset-2" data-checked={checked} data-source={s.id}>
            <input
              type="checkbox"
              className="visually-hidden"
              checked={checked}
              onChange={() => toggle(s.id)}
              aria-describedby={`source-${s.id}-desc`}
            />
            <span className="contents [&>:first-child]:col-1 [&>:first-child]:row-[1/span_2]">
              <SourceLogo source={s.id} size={24} />
              <span className="col-4 row-[1/span_2] grid size-4.5 place-items-center rounded-xs border border-line-strong text-transparent transition-[background-color,border-color,color] in-data-[checked=true]:border-fg in-data-[checked=true]:bg-fg in-data-[checked=true]:text-bg max-600:col-3 max-600:row-[1/span_3] [&_svg]:size-3 [&_svg]:stroke-3" aria-hidden="true">
                <CheckIcon />
              </span>
            </span>
            <span className="col-2 row-1 font-medium">{s.name}</span>
            <span id={`source-${s.id}-desc`} className="col-2 row-2 -mt-3 text-sm text-fg-2">
              {s.description}
            </span>
            <span className="col-3 row-[1/span_2] text-xs whitespace-nowrap text-fg-3 max-600:col-2 max-600:row-3 max-600:-mt-3" data-preview={s.preview}>
              {s.preview ? "Preview data ready" : "Connects later"}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function SourcesForm({ initial, mode }: { initial: SourceId[]; mode: "onboarding" | "settings" }) {
  const router = useRouter();
  const [value, setValue] = useState<SourceId[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = value.join() !== initial.join();
  const all = value.length === SOURCE_IDS.length;

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    const { error } = await authClient.updateUser({ sources: value });
    setBusy(false);
    if (error) {
      setError(authErrorMessage(error, "Couldn't save your sources. Try again."));
      return;
    }
    if (mode === "onboarding") {
      router.replace("/dashboard");
    } else {
      setSaved(true);
    }
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <SourceGrid
        value={value}
        onChange={(next) => {
          setValue(next);
          setSaved(false);
        }}
      />
      <FormError icon>{error}</FormError>
      <div className="flex flex-wrap items-center justify-end gap-4">
        <p className="mr-auto flex items-center gap-3 text-sm text-fg-2" aria-live="polite">
          {value.length === 0 ? "Pick at least one source." : `${value.length} of ${SOURCE_IDS.length} selected`}
          <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-fg underline decoration-line-strong underline-offset-3 hover:decoration-current" onClick={() => setValue(all ? [] : [...SOURCE_IDS])}>
            {all ? "Clear" : "Select all"}
          </button>
        </p>
        {saved && !dirty && (
          <span className="inline-flex items-center gap-1 text-sm text-fg-2">
            <CheckIcon /> Saved
          </span>
        )}
        <BusyButton
          busy={busy}
          type="button"
          className={`btn btn-primary ${mode === "onboarding" ? "btn-lg" : ""}`}
          disabled={busy || value.length === 0 || (mode === "settings" && !dirty)}
          onClick={save}
        >
          {mode === "onboarding" ? (
            <>
              Continue to your dashboard <ArrowRightIcon />
            </>
          ) : (
            "Save sources"
          )}
        </BusyButton>
      </div>
    </div>
  );
}
