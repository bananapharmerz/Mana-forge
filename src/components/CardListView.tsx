"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ManaCost } from "./ManaText";

// Commander pages show suggestions as a grid of card images, which is heavy on a slow phone.
// "List" swaps every grid on the page for a plain table (no card images). The image grid stays the
// default; the choice is remembered in this browser only (localStorage), nothing is sent anywhere.

export type CardListRow = {
  name: string;
  type: string;
  cost: string | null;
  pct: number;
  price: string | null;
};

type View = "grid" | "list";
const KEY = "mf_card_view";
// Used when storage is blocked (private mode, strict settings), so the toggle still works for this visit.
let memory: View = "grid";
const listeners = new Set<() => void>();

function readView(): View {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "list" || v === "grid") return v;
  } catch {
    /* storage blocked: fall back to this visit's choice */
  }
  return memory;
}

function setView(v: View) {
  memory = v;
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

// The server (and the first render in the browser) always use the grid, so the HTML matches and
// there's no hydration mismatch; a saved "list" choice switches over right after.
function useView(): View {
  return useSyncExternalStore(subscribe, readView, () => "grid");
}

/** The Images / List switch, with a one-line hint for people on slow phones. */
export function CardViewToggle() {
  const view = useView();
  const btn = (v: View, label: string) => (
    <button
      type="button"
      onClick={() => setView(v)}
      aria-pressed={view === v}
      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
        view === v ? "bg-gold text-black" : "text-muted hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <div role="group" aria-label="How to show cards" className="inline-flex rounded-lg border border-border p-0.5">
        {btn("grid", "Images")}
        {btn("list", "List")}
      </div>
      <p className="text-xs text-muted">On a slow phone? Switch to list view.</p>
    </div>
  );
}

/** Shows the server-rendered image grid, or the same cards as a table when List is picked. */
export function CardSection({ grid, rows }: { grid: ReactNode; rows: CardListRow[] }) {
  const view = useView();
  if (view === "grid") return <>{grid}</>;
  return (
    <div className="card-frame overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">Card</th>
            <th scope="col" className="hidden px-3 py-2 font-semibold sm:table-cell">Type</th>
            <th scope="col" className="px-3 py-2 font-semibold">Cost</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Decks</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-t border-border">
              <td className="px-3 py-1.5">
                <CopyName name={r.name} />
              </td>
              <td className="hidden px-3 py-1.5 text-xs text-muted sm:table-cell">{r.type}</td>
              <td className="px-3 py-1.5">
                <ManaCost cost={r.cost} />
              </td>
              <td className="px-3 py-1.5 text-right tabular-nums text-muted">{r.pct.toFixed(0)}%</td>
              <td className="px-3 py-1.5 text-right tabular-nums text-muted">{r.price ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A card name you can click (or Enter/Space on) to copy, e.g. to paste into a decklist elsewhere.
function CopyName({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(name);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: nothing to confirm */
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      title="Copy card name"
      className="text-left font-medium text-foreground hover:text-gold-bright"
    >
      {name}
      <span aria-live="polite" className="ml-2 text-[10px] font-normal text-gold-bright">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
