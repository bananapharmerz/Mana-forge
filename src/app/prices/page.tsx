import PageHeader from "@/components/PageHeader";
import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { livePrices, mostPlayedWith, mostValuable, priceHistory, searchCardPrices, trackerStats, weeklyMovers, type Mover, type PlayedWith, type PriceHit } from "@/lib/prices";
import { signedPct, usd } from "@/lib/livePrice";
import Watchlist, { type WatchRow } from "./Watchlist";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Card price tracker",
  alternates: { canonical: "/prices" },
  description: "Follow Magic: The Gathering card prices: your watchlist with target prices, and the week's biggest movers in Commander decks.",
  openGraph: { images: ["/opengraph-image"], title: "Card price tracker · Mana Forge", description: "Follow Magic: The Gathering card prices: your watchlist with target prices, and the week's biggest movers in Commander decks." },
};

function MoverList({ title, rows: allRows, up, played, empty }: { title: string; rows: Mover[]; up: boolean; played: Record<string, PlayedWith>; empty: string }) {
  // A row without a name or a usable price would render as a blank line, so leave it out.
  const rows = allRows.filter((m) => m.name && Number.isFinite(m.usd) && Number.isFinite(m.pct));
  return (
    <div className="card-frame p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((m) => (
            <li key={m.scryfallId} className="flex items-center gap-3 text-sm">
              {m.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.imageUrl} alt="" className="h-10 w-7 shrink-0 rounded-sm object-cover object-top" loading="lazy" />
              ) : (
                <span className="h-10 w-7 shrink-0 rounded-sm bg-surface-raised" />
              )}
              <span className="min-w-0 flex-1">
                <Link href={`/prices/card/${m.scryfallId}`} className="block truncate text-foreground hover:text-gold-bright hover:underline">{m.name}</Link>
                <span className="block truncate text-[11px] text-muted">{m.setName}</span>
                {/* Where the card is played, from our own public decks: a fact, not a reason for the move. */}
                {played[m.name] && (
                  <Link
                    href={`/decks/${encodeURIComponent(played[m.name].commander)}`}
                    className="block truncate text-[11px] text-gold-bright hover:underline"
                    title={`In ${played[m.name].decks} public Mana Forge decks with this commander`}
                  >
                    Most played with {played[m.name].commander}
                  </Link>
                )}
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-mono text-foreground">{usd(m.usd)}</span>
                <span className={`block text-[11px] font-semibold ${up ? "text-up" : "text-down"}`}>
                  {/* Say the window: a bare percentage doesn't tell you over what period it moved. */}
                  {up ? "▲" : "▼"} {signedPct(m.pct)} in 7 days
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  );
}

function SearchResults({ q, hits }: { q: string; hits: PriceHit[] }) {
  return (
    <section className="mb-10" aria-live="polite">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
        {hits.length ? `${hits.length === 24 ? "Top 24" : hits.length} printing${hits.length === 1 ? "" : "s"} matching “${q}”, priciest first` : `No paper cards match “${q}”. Check the spelling, or try part of the name.`}
      </h2>
      {(() => {
        // Most people own an ordinary copy, so say what the cheapest regular printing costs first.
        const plain = hits.map((h) => h.usd).filter((v): v is number => v !== null);
        if (plain.length < 2) return null;
        return (
          <p className="mb-3 text-sm text-foreground">
            Cheapest regular copy <b className="font-mono text-gold-bright">{usd(Math.min(...plain))}</b>
            <span className="text-muted"> · priciest {usd(Math.max(...plain))}</span>
          </p>
        );
      })()}
      {hits.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {hits.map((c) => (
            <li key={c.scryfallId}>
              <Link href={`/prices/card/${c.scryfallId}`} className="card-frame flex items-center gap-3 p-2.5 text-sm transition-colors hover:border-gold">
                {c.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt="" className="h-14 w-10 shrink-0 rounded-sm object-cover object-top" loading="lazy" />
                ) : (
                  <span className="h-14 w-10 shrink-0 rounded-sm bg-surface-raised" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{c.name}</span>
                  <span className="block truncate text-[11px] text-muted">{c.setName}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-gold-bright">{c.usd !== null ? usd(c.usd) : "—"}</span>
                  {c.usdFoil !== null && <span className="block text-[11px] text-muted">foil {usd(c.usdFoil)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function PricesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const session = await auth();
  const uid = session?.user?.id;
  const [found, movers, valuable, stats, watches] = await Promise.all([
    q ? searchCardPrices(q) : Promise.resolve([] as PriceHit[]),
    weeklyMovers(6),
    mostValuable(8),
    trackerStats(),
    uid ? db.priceWatch.findMany({ where: { userId: uid }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const me = uid ? await db.user.findUnique({ where: { id: uid }, select: { tier: true } }) : null;
  const ids = watches.map((w) => w.scryfallId);
  const [prices, history, cards, played] = await Promise.all([
    livePrices(ids),
    priceHistory(ids, 30),
    ids.length ? db.cardPrice.findMany({ where: { scryfallId: { in: ids } }, select: { scryfallId: true, setName: true, imageUrl: true } }) : Promise.resolve([]),
    mostPlayedWith([...movers.up, ...movers.down].map((m) => m.name)),
  ]);
  const meta = new Map(cards.map((c) => [c.scryfallId, c]));
  const rows: WatchRow[] = watches.map((w) => ({
    id: w.id,
    scryfallId: w.scryfallId,
    name: w.name,
    setName: meta.get(w.scryfallId)?.setName ?? null,
    imageUrl: meta.get(w.scryfallId)?.imageUrl ?? null,
    usd: prices[w.scryfallId]?.usd ?? prices[w.scryfallId]?.usdFoil ?? null,
    weekAgoUsd: prices[w.scryfallId]?.weekAgoUsd ?? null,
    targetUsd: w.targetUsd,
    history: (history[w.scryfallId] ?? []).map((h) => h.usd),
  }));
  const hits = rows.filter((r) => r.targetUsd !== null && r.usd !== null && r.usd <= r.targetUsd);

  return (
    <>
      <PageHeader title="Know what your cards are worth" description={`Daily Scryfall prices for ${stats.cards.toLocaleString("en-US")} printings in ${SITE.name} decks and watchlists. Watch a card, set the price you'd pay, and see it flagged when it drops there.`} width="max-w-6xl" />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <form action="/prices" method="GET" role="search" className="mb-6 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Look up any card's price…"
          aria-label="Card name"
          autoComplete="off"
          enterKeyHint="search"
          className="w-full max-w-md rounded-md border border-border bg-surface px-3 py-2 text-base text-foreground placeholder:text-muted focus:border-gold focus:outline-none sm:text-sm"
        />
        <button type="submit" className="rounded-md bg-gold px-4 py-2 text-sm font-semibold text-black hover:bg-gold-bright">
          Search
        </button>
        {q && (
          <Link href="/prices" className="flex items-center rounded-md border border-border px-4 py-2 text-sm text-muted hover:border-gold hover:text-foreground">
            Clear
          </Link>
        )}
      </form>
      {q && <SearchResults q={q} hits={found} />}
      {uid && (
      <section className="mb-10">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-foreground">Your watchlist</h2>
          {hits.length > 0 && (
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700">
              {hits.length} at or below your target
            </span>
          )}
        </div>
        {uid ? (
          <Watchlist rows={rows} premium={me?.tier === "premium"} />
        ) : (
          <div className="card-frame p-6 text-center text-sm text-muted">
            <Link href="/signup?callbackUrl=/prices" className="font-semibold text-gold-bright underline">Create a free account</Link> to watch cards and set the price you&apos;d pay. Already have one?{" "}
            <Link href="/login?callbackUrl=/prices" className="underline hover:text-gold-bright">Sign in</Link>.
          </div>
        )}
      </section>

      )}
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-foreground">This week</h2>
        <Link href="/prices/movers" className="text-sm text-gold-bright underline hover:text-foreground">All price movers, week by week →</Link>
      </div>
      <section className="grid gap-4 md:grid-cols-3">
        <MoverList title="Up this week" rows={movers.up} up played={played} empty="No big rises this week." />
        <MoverList title="Down this week" rows={movers.down} up={false} played={played} empty="No big drops this week." />
        <div className="card-frame p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Most valuable in {SITE.name} decks</h2>
          {valuable.length ? (
            <ol className="space-y-1.5 text-sm">
              {valuable.map((c, i) => (
                <li key={c.scryfallId} className="flex items-center gap-2">
                  <span className="w-4 text-right text-[11px] text-muted">{i + 1}</span>
                  <Link href={`/prices/card/${c.scryfallId}`} className="min-w-0 flex-1 truncate text-foreground hover:text-gold-bright hover:underline" title={c.setName ?? undefined}>{c.name}</Link>
                  <span className="font-mono text-gold-bright">{usd(c.usd ?? 0)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Prices are being collected; check back shortly.</p>
          )}
        </div>
      </section>

      {/* Most visits ended here, so offer a next step. Three links at most; Premium is labelled as paid. */}
      <nav aria-label="Keep going" className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Keep going</span>
        <Link href="/prices/budget-staples" className="text-gold-bright underline hover:text-foreground">Budget staples →</Link>
        <Link href="/deck-builder" className="text-gold-bright underline hover:text-foreground">Build a deck →</Link>
        {me?.tier !== "premium" && (
          <Link href="/premium" className="text-gold-bright underline hover:text-foreground">
            More price alerts and deck value <span className="text-muted no-underline">(Premium, paid)</span> →
          </Link>
        )}
      </nav>

      {!uid && (
        <section className="mt-10">
          <h2 className="mb-3 font-display text-2xl font-semibold text-foreground">Your watchlist</h2>
          <div className="card-frame p-6 text-center text-sm text-muted">
            <Link href="/signup?callbackUrl=/prices" className="font-semibold text-gold-bright underline">Create a free account</Link> to watch cards and set the price you&apos;d pay. Already have one?{" "}
            <Link href="/login?callbackUrl=/prices" className="underline hover:text-gold-bright">Sign in</Link>.
          </div>
        </section>
      )}

      <p className="mt-8 text-center text-[11px] text-muted">
        {stats.updatedAt ? `Last updated ${new Date(stats.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}. ` : ""}
        Prices are Scryfall&apos;s daily market prices (TCGplayer, USD) and may differ from what stores charge.
      </p>
    </div>
    </>
  );
}
