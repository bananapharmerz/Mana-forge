"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { searchCards, cardImage, ScryfallBusyError, type ScryfallCard } from "@/lib/scryfall";

// "Find cards": Scryfall search syntax right inside the deck editor, so players can look for a
// role ("ramp under 2 mana", "cheap card draw") without leaving for Scryfall. The name search
// next to it only autocompletes names. Free for everyone: it's Scryfall's data, not ours to lock.

const MIN_CHARS = 3;
const MAX_CHARS = 200;
const PAUSE_MS = 400;
const SHOWN = 24;

// The cheatsheet: one tap puts the snippet into the box, so nobody has to know the syntax first.
const CHIPS: { label: string; snippet: string }[] = [
  { label: "Creatures", snippet: "t:creature" },
  { label: "Draws cards", snippet: 'o:"draw a card"' },
  { label: "2 mana or less", snippet: "mv<=2" },
  { label: "Game Changers", snippet: "is:gamechanger" },
  { label: "Under $1", snippet: "usd<1" },
  { label: "No reprints", snippet: "-is:reprint" },
];

// Scryfall's colour-identity filter for the deck's commander(s). Colourless commanders get "c";
// with no commander yet we only add the format filter.
function identityFilter(colors: string[] | null): string {
  if (colors === null) return "";
  const order = ["W", "U", "B", "R", "G"];
  const letters = order.filter((c) => colors.includes(c)).join("").toLowerCase();
  return `id<=${letters || "c"}`;
}

export default function FindCardsPanel({
  commanderColors,
  onAdd,
}: {
  // null = no commander chosen yet.
  commanderColors: string[] | null;
  onAdd: (name: string) => void;
}) {
  const [value, setValue] = useState("");
  const [results, setResults] = useState<ScryfallCard[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "busy" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAsked = useRef("");

  const auto = ["f:commander", identityFilter(commanderColors)].filter(Boolean).join(" ");
  const query = value.trim().slice(0, MAX_CHARS);

  async function run(q: string) {
    if (q.length < MIN_CHARS) return;
    const full = `${auto} ${q}`;
    if (full === lastAsked.current) return;
    lastAsked.current = full;
    setState("loading");
    try {
      const res = await searchCards(full);
      // A newer search started while this one was on its way: drop the old answer.
      if (lastAsked.current !== full) return;
      setResults(res.data ?? []);
      setTotal(res.total_cards ?? res.data?.length ?? 0);
      setState("idle");
    } catch (e) {
      if (lastAsked.current !== full) return;
      setResults([]);
      setTotal(null);
      setState(e instanceof ScryfallBusyError ? "busy" : "error");
    }
  }

  // Search after a short pause in typing, so every keystroke doesn't become a Scryfall call.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (query.length < MIN_CHARS) return;
    timer.current = setTimeout(() => void run(query), PAUSE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, auto]);

  function addChip(snippet: string) {
    setValue((v) => (v.includes(snippet) ? v : `${v.trim()} ${snippet}`.trim().slice(0, MAX_CHARS)));
  }

  const short = query.length > 0 && query.length < MIN_CHARS;
  const searching = query.length >= MIN_CHARS;

  return (
    <div>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value.slice(0, MAX_CHARS))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            void run(query);
          }
        }}
        maxLength={MAX_CHARS}
        placeholder='Try: o:"create a treasure" mv<=3'
        aria-label="Find cards with Scryfall search"
        className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-gold focus:outline-none"
      />
      <p className="mt-1 text-[11px] text-muted">
        We add <code className="text-foreground">{auto}</code> for you, so every result is legal in this deck.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CHIPS.map((c) => (
          <button
            key={c.snippet}
            type="button"
            onClick={() => addChip(c.snippet)}
            title={c.snippet}
            className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted hover:border-gold hover:text-foreground"
          >
            {c.label} <span className="font-mono opacity-70">{c.snippet}</span>
          </button>
        ))}
      </div>

      {short && <p className="mt-2 text-xs text-muted">Keep typing: at least {MIN_CHARS} characters.</p>}
      {searching && state === "loading" && <p className="mt-2 text-xs text-muted">Searching...</p>}
      {searching && state === "busy" && (
        <p className="mt-2 text-xs text-down">Scryfall is busy right now. Give it a moment and press Enter again.</p>
      )}
      {searching && state === "error" && (
        <p className="mt-2 text-xs text-down">That search didn&apos;t work. Check the syntax and try again.</p>
      )}
      {searching && state === "idle" && total !== null && (
        <p className="mt-2 text-xs text-muted">
          {total === 0
            ? "No cards found."
            : `${total.toLocaleString("en-US")} card${total === 1 ? "" : "s"} found${total > SHOWN ? `, showing the top ${SHOWN} by EDHREC popularity` : ""}. Tap one to add it.`}
        </p>
      )}
      {searching && state === "idle" && results.length > 0 && (
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {results.slice(0, SHOWN).map((card) => {
            const img = cardImage(card);
            return (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onAdd(card.name)}
                  title={`Add ${card.name}`}
                  className="block w-full rounded-md text-left hover:ring-2 hover:ring-gold focus:outline-none focus:ring-2 focus:ring-gold"
                >
                  {img ? (
                    <Image src={img} alt={card.name} width={146} height={204} className="w-full rounded-md" />
                  ) : (
                    <span className="flex aspect-[146/204] w-full items-center justify-center rounded-md bg-surface-raised p-1 text-center text-[11px] text-foreground">
                      {card.name}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
