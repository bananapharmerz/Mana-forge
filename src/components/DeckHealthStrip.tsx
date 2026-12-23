"use client";

import { useEffect, useState } from "react";
import { getCardRoles } from "@/app/actions/deckRoles";
import { DECK_ROLES, ROLE_RANGES, type DeckRole } from "@/lib/deckRoles";
import type { DeckCard } from "@/lib/deckTypes";

// Answers kept for the whole visit, shared by every strip on the page: each card is looked up
// once, so adding a card only asks about that card.
const known = new Map<string, DeckRole[]>();

const LABELS: Record<DeckRole | "land", { label: string; hint: string }> = {
  land: { label: "Lands", hint: "Land cards in the 99" },
  ramp: { label: "Ramp", hint: "Mana rocks, dorks, land fetch and Treasure makers" },
  draw: { label: "Draw", hint: "Cards that draw or let you play extra cards" },
  removal: { label: "Removal", hint: "Single-target removal and counterspells" },
  wipe: { label: "Wipes", hint: "Board wipes and other mass removal" },
};

// How a count sits against the loose rule-of-thumb range: only a nudge, never a verdict.
function tone(n: number, [lo, hi]: [number, number]): string {
  if (n < lo) return "text-premium";
  if (n > hi) return "text-foreground";
  return "text-gold-bright";
}

// A quick "Deck health" tally of lands, ramp, draw, removal and wipes, so players don't have to
// count by hand. Tags come from the cards' rules text, so it's labelled as an estimate.
export default function DeckHealthStrip({ cards }: { cards: DeckCard[] }) {
  const [, setVersion] = useState(0);
  const [limited, setLimited] = useState(false);
  const names = [...new Set(cards.map((c) => c.name))].sort();
  const key = names.join("\n");

  useEffect(() => {
    const missing = key.split("\n").filter((n) => n && !known.has(n));
    if (missing.length === 0) return;
    let live = true;
    // Wait a moment so adding several cards in a row becomes one request.
    const t = setTimeout(() => {
      getCardRoles(missing)
        .then((res) => {
          if (!live) return;
          if (res === null) return setLimited(true);
          // Cards we couldn't read are remembered as "no role" so we don't keep asking.
          for (const n of missing) known.set(n, res[n] ?? []);
          setLimited(false);
          setVersion((v) => v + 1);
        })
        .catch(() => {});
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]);

  if (cards.length === 0) return null;

  const counts: Record<DeckRole | "land", number> = { land: 0, ramp: 0, draw: 0, removal: 0, wipe: 0 };
  let pending = false;
  for (const c of cards) {
    if (/\bland\b/i.test(c.typeLine.split(" // ")[0])) counts.land += c.quantity;
    const roles = known.get(c.name);
    if (!roles) pending = true;
    for (const r of roles ?? []) counts[r] += c.quantity;
  }

  return (
    <div className="card-frame mt-4 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Deck health</h3>
      <ul className="grid grid-cols-5 gap-1 text-center">
        {(["land", ...DECK_ROLES] as const).map((r) => (
          <li key={r} title={`${LABELS[r].hint}. Rule of thumb: ${ROLE_RANGES[r][0]}-${ROLE_RANGES[r][1]}.`}>
            <p className={`text-lg font-bold ${tone(counts[r], ROLE_RANGES[r])}`}>{counts[r]}</p>
            <p className="text-[10px] text-muted">{LABELS[r].label}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] leading-snug text-muted">
        {limited
          ? "Too many lookups for now; counts update again in a few minutes."
          : pending
            ? "Reading card text..."
            : "Estimate, auto-tagged from card text, so odd wordings can slip through. Hover a number for the rule of thumb."}
      </p>
    </div>
  );
}
