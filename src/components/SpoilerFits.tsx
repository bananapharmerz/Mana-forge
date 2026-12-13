"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSpoilerFits, type SpoilerFitsResult } from "@/app/actions/spoilerFits";

// "Fits your decks" strip above a set's spoiler gallery. It's personal, so it's fetched after the
// page loads: the gallery itself stays a cached page and never waits on this. Says nothing at all
// while loading or when nothing fits, so the spoilers stay the star.
export default function SpoilerFits({ setCode }: { setCode: string }) {
  const [data, setData] = useState<SpoilerFitsResult | null>(null);

  useEffect(() => {
    let live = true;
    getSpoilerFits(setCode)
      .then((r) => live && setData(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [setCode]);

  if (!data) return null;

  if (!data.signedIn) {
    return (
      <p className="mb-6 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
        Wondering what in this set fits your decks?{" "}
        <Link href={`/signup?callbackUrl=${encodeURIComponent(`/spoilers/${setCode.toLowerCase()}`)}`} className="font-semibold text-gold-bright hover:underline">
          Save a deck free
        </Link>{" "}
        and we&apos;ll point out the new cards that might slot in.
      </p>
    );
  }

  if (data.decks.length === 0) return null;
  const more = !data.premium && data.deckCount > data.checked;

  return (
    <section className="mb-8 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 className="font-display text-xl font-semibold text-foreground">Fits your decks</h2>
      <p className="mt-1 text-xs text-muted">
        New cards in your commander&apos;s colours that share a creature or card type with what&apos;s already in the deck. They might fit; you know your deck best.
      </p>
      <div className="mt-4 flex flex-col gap-5">
        {data.decks.map((d) => (
          <div key={d.deckId}>
            <Link href={`/deck-builder/${d.deckId}`} className="text-sm font-semibold text-foreground hover:text-gold-bright">
              {d.deckName} <span className="font-normal text-muted">· {d.commander}</span>
            </Link>
            <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
              {d.cards.map((c) => (
                <a key={c.name} href={c.url} target="_blank" rel="noopener nofollow" className="group w-28 shrink-0" title={c.name}>
                  <div className="aspect-[488/680] overflow-hidden rounded-lg bg-surface-raised ring-1 ring-border group-hover:ring-gold">
                    {c.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.image} alt={c.name} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center p-2 text-center text-xs text-muted">{c.name}</div>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted">{c.shared.slice(0, 2).join(", ")}</p>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
      {more && (
        <p className="mt-4 text-sm text-muted">
          That&apos;s your most recent deck.{" "}
          <Link href="/premium" className="font-semibold text-gold-bright hover:underline">
            Premium
          </Link>{" "}
          checks all {Math.min(data.deckCount, 20)} of your decks against every new set.
        </p>
      )}
    </section>
  );
}
