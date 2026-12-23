"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import GameChangersPanel from "@/components/GameChangersPanel";
import { IMPORT_PREFILL_KEY, MAX_IMPORT_CHARS, parseDecklist } from "@/lib/decklistParse";

// Paste a list, see which cards set its bracket. Everything runs in the browser: the list is
// never sent to us or stored, and the Game Changers come from the same cached list the deck
// builder uses, so a busy evening of bracket checks costs the server nothing extra.
export default function BracketCheck() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [cards, setCards] = useState<string[] | null>(null);

  function check() {
    setCards(parseDecklist(input).lines.map((l) => l.name));
  }

  // Hand the same list to the import page so the player doesn't paste it twice.
  function save() {
    try {
      sessionStorage.setItem(IMPORT_PREFILL_KEY, input.slice(0, MAX_IMPORT_CHARS));
    } catch {
      // Storage blocked: the import page still opens, they just paste again.
    }
    router.push("/import");
  }

  return (
    <div>
      <label htmlFor="bracket-list" className="mb-2 block text-sm font-semibold text-foreground">
        Your decklist
      </label>
      <textarea
        id="bracket-list"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setCards(null);
        }}
        maxLength={MAX_IMPORT_CHARS}
        rows={14}
        spellCheck={false}
        placeholder={"1 Sol Ring\n1 Cyclonic Rift\n1 Time Warp\n..."}
        className="w-full rounded-md border border-border bg-surface p-3 font-mono text-sm text-foreground placeholder:text-muted focus:border-gold focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={check}
          disabled={!input.trim()}
          className="rounded-md bg-gold px-4 py-2 text-sm font-semibold text-black hover:bg-gold-bright disabled:opacity-50"
        >
          Check bracket
        </button>
        <span className="text-xs text-muted">No account needed. Your list stays in your browser.</span>
      </div>

      {cards && cards.length === 0 && (
        <p className="mt-4 text-sm text-muted">
          We couldn&apos;t find any cards in that. Try one card per line, like &quot;1 Sol Ring&quot;.
        </p>
      )}
      {cards && cards.length > 0 && (
        <>
          <p className="mt-4 text-xs text-muted">
            Checked {cards.length} card{cards.length === 1 ? "" : "s"}.
          </p>
          <GameChangersPanel cards={cards} />
          <div className="card-frame mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-foreground">Want to tune it? Open this list in the deck builder.</p>
            <button
              type="button"
              onClick={save}
              className="rounded-md border border-gold px-4 py-2 text-sm font-semibold text-gold-bright hover:bg-gold hover:text-black"
            >
              Save this deck in the builder
            </button>
          </div>
        </>
      )}
    </div>
  );
}
