import ArtBand from "@/components/ArtBand";
import { ManaCost, ManaText } from "@/components/ManaText";
import SupporterBadge from "@/components/SupporterBadge";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  cardImage,
  cardArtist,
  getCardByName,
  getCardsByNames,
  type ScryfallCard,
} from "@/lib/scryfall";
import ManaPips from "@/components/ManaPips";
import CardTypeChart from "@/components/CardTypeChart";
import ManaCurveChart from "@/components/ManaCurveChart";
import EdhrecCardTile from "@/components/EdhrecCardTile";
import SectionJumpDrawer from "@/components/SectionJumpDrawer";
import PublicDeckCard from "@/components/PublicDeckCard";
import CardSelectButton from "@/components/CardSelectButton";
import PartnerCardStack from "@/components/PartnerCardStack";
import { extractPartnerWithName, partnerKindOf } from "@/lib/partnerMechanics";
import { db } from "@/lib/db";
import { scryfallCardToDeckCard, type DeckCard } from "@/lib/deckTypes";
import {
  getEdhrecCommanderData,
  getTypeSections,
  getNewCards,
  getMostPlayed,
  getEdhrecPublicDecks,
  getEdhrecDeckSource,
  type EdhrecCardView,
} from "@/lib/edhrec";
import { SITE } from "@/lib/site";
import type { Metadata } from "next";
import { authorName } from "@/lib/author";
import CommanderGuide from "@/components/CommanderGuide";
import CommanderFaq from "@/components/CommanderFaq";
import RisingFalling from "@/components/RisingFalling";
import { cardTrends } from "@/lib/trending";

export async function generateMetadata({ params }: { params: Promise<{ commander: string }> }): Promise<Metadata> {
  const { commander } = await params;
  const asked = decodeURIComponent(commander);
  // Same cached requests the page itself makes, so this adds no extra fetches.
  const card = await getCardByName(asked, { commanderOnly: true }).catch(() => null);
  // Not a real commander: the page below 404s, but metadata still runs — so keep these out of the
  // index rather than emit a keyword-rich, indexable title for a page whose body says the card
  // doesn't exist. Without this, a crawled /decks/<anything> is a soft 404 Google will index.
  if (!card) {
    return { title: "Commander not found", robots: { index: false, follow: false } };
  }
  const name = card.name;
  const [count, edhrec] = await Promise.all([
    db.deck.count({ where: { commanderName: name, isPublic: true } }).catch(() => 0),
    card ? getEdhrecCommanderData(name).catch(() => null) : Promise.resolve(null),
  ]);
  const top = edhrec ? getMostPlayed(edhrec, 40).sort((a, b) => b.num_decks / (b.potential_decks || 1) - a.num_decks / (a.potential_decks || 1)).slice(0, 3).map((c) => c.name) : [];
  const short = name.split(",")[0].split(" // ")[0];
  const description = [
    `${name} Commander (EDH) deck guide: the cards ${short} decks play most${top.length ? ` (${top.join("; ")})` : ""}, the average land count, combos`,
    count ? ` and ${count} decklist${count === 1 ? "" : "s"} from players.` : " and decklists.",
    ` Free deck builder with card prices.`,
  ].join("");
  const art = card?.image_uris?.art_crop ?? card?.card_faces?.[0]?.image_uris?.art_crop;
  const url = `/decks/${encodeURIComponent(name)}`;
  return {
    // A commander page with no Mana Forge decks is only EDHREC/Scryfall data, which Google (and
    // AdSense) count as thin, copied content. It stays useful for visitors but is offered to
    // search engines only once players here have published a deck for it.
    ...(count === 0 ? { robots: { index: false, follow: true } } : {}),
    title: `${name} Commander Deck: Top Cards & Decklists`,
    description: description.slice(0, 300),
    alternates: { canonical: url },
    openGraph: {
      title: `${name} Commander Deck · ${SITE.name}`,
      description: description.slice(0, 300),
      url,
      images: art ? [{ url: art, alt: `${name} card art` }] : [{ url: "/opengraph-image", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", images: art ? [art] : undefined },
  };
}

export const revalidate = 3600;

function CardGrid({
  cards,
  byName,
}: {
  cards: EdhrecCardView[];
  byName: Map<string, ScryfallCard>;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
      {cards.map((c) => (
        <EdhrecCardTile
          key={c.name}
          name={c.name}
          pctDecks={c.potential_decks > 0 ? (c.num_decks / c.potential_decks) * 100 : 0}
          synergy={c.synergy}
          numDecks={c.num_decks}
          scryfall={byName.get(c.name)}
        />
      ))}
    </div>
  );
}

export default async function CommanderDecksPage({
  params,
}: {
  params: Promise<{ commander: string }>;
}) {
  const { commander } = await params;
  const commanderName = decodeURIComponent(commander);
  const card = await getCardByName(commanderName, { commanderOnly: true });

  if (!card) notFound();

  const img = cardImage(card);

  // A specific "Partner with X" pairing is shown as both cards together, same stacked tile the
  // commanders grid uses (hover or swap to bring either one to the front).
  const partnerName = extractPartnerWithName(card);
  const partnerCard = partnerName ? await getCardByName(partnerName) : null;
  const partnerImg = partnerCard ? cardImage(partnerCard) : undefined;

  const [siteDecks, edhrec, edhrecDecks] = await Promise.all([
    db.deck.findMany({
      where: { commanderName: card.name, isPublic: true },
      include: { owner: { select: { name: true, tier: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    getEdhrecCommanderData(card.name),
    // EDHREC's deck file for a commander can be 10MB+; on a cold start the page waits at most 0.4s for it
    // (the section appears for the next visitor once it's loaded).
    getEdhrecPublicDecks(card.name, 24, 400),
  ]);

  // Credit links that aren't ready within a second fill in for the next visitor. They load while
  // the card details below are fetched, not before.
  const deckSourcesP = Promise.all(
    (edhrecDecks ?? []).map(async (d) => [d.urlhash, await getEdhrecDeckSource(d.urlhash, 300)] as const)
  );

  // What's gaining or losing ground in this commander's decks on this site (needs a few decks).
  const trends = cardTrends(siteDecks);

  // Full most-played list, kept for the mana curve and the commander guide (needs the whole spread).
  const typeSectionsAll = edhrec ? getTypeSections(edhrec) : [];
  const mostPlayed = edhrec ? getMostPlayed(edhrec, 250) : [];

  // What we actually show is kept short and useful, EDHREC-style: a top-cards highlight and five
  // cards per type — with mana rocks and lands left out, since nearly every deck runs those and a
  // 190-card wall just buries the rest of the page.
  const EXCLUDE_SECTION_TAGS = new Set(["manaartifacts", "utilitylands", "lands"]);
  const typeSections = typeSectionsAll
    .filter((s) => !EXCLUDE_SECTION_TAGS.has(s.tag))
    .map((s) => ({ ...s, cardviews: s.cardviews.slice(0, 5) }));
  const rockNames = new Set(
    (typeSectionsAll.find((s) => s.tag === "manaartifacts")?.cardviews ?? []).map((c) => c.name)
  );
  const topCards = mostPlayed.filter((c) => !rockNames.has(c.name)).slice(0, 10);
  const newCards = edhrec ? getNewCards(edhrec).slice(0, 10) : [];

  const allNames = Array.from(
    new Set([
      ...mostPlayed.map((c) => c.name),
      ...topCards.map((c) => c.name),
      ...newCards.map((c) => c.name),
      ...typeSections.flatMap((s) => s.cardviews.map((c) => c.name)),
    ])
  );
  const [scryfallCards, deckSourceEntries] = await Promise.all([allNames.length > 0 ? getCardsByNames(allNames) : Promise.resolve([]), deckSourcesP]);
  const deckSources = new Map(deckSourceEntries);
  // Key by the full Scryfall name AND the front face, so EDHREC's front-face-only names for
  // double-faced cards (MDFCs, transform, adventures, split, battles — "Malakir Rebirth" for
  // "Malakir Rebirth // Malakir Mire") still resolve to their card. Without the front-face key
  // those cards found no Scryfall data, so they showed no art and no add button.
  const byName = new Map<string, ScryfallCard>();
  for (const c of scryfallCards) {
    byName.set(c.name, c);
    const front = c.name.split(" // ")[0];
    if (front !== c.name && !byName.has(front)) byName.set(front, c);
  }

  // Play-rate-weighted mana curve: each card contributes its real play rate (num_decks /
  // potential_decks) to its CMC bucket — roughly "expected copies of a CMC-N card per deck" —
  // rather than counting every commonly-played card equally, then normalized to sum to 100%
  // so it reads as "X% of your nonland cards cost N mana" like a real average deck.
  const curveWeights = new Map<number, number>();
  for (const c of mostPlayed) {
    const cmc = byName.get(c.name)?.cmc;
    if (cmc === undefined) continue;
    const rate = c.potential_decks > 0 ? c.num_decks / c.potential_decks : 0;
    const bucket = Math.min(Math.floor(cmc), 7);
    curveWeights.set(bucket, (curveWeights.get(bucket) ?? 0) + rate);
  }
  const curveTotal = Array.from(curveWeights.values()).reduce((s, w) => s + w, 0) || 1;
  const manaCurve = Array.from({ length: 8 }, (_, i) => ({
    label: i === 7 ? "7+" : String(i),
    pct: ((curveWeights.get(i) ?? 0) / curveTotal) * 100,
  }));

  const jumpTabs = [
    { id: "most-played", label: "Top Cards", show: topCards.length > 0 },
    { id: "new-cards", label: "New Cards", show: newCards.length > 0 },
    ...typeSections.map((s) => ({ id: s.tag, label: s.label, show: true })),
    { id: "public-decks", label: "Public Decks", show: !!edhrecDecks && edhrecDecks.length > 0 },
    { id: "trending", label: "Rising & Falling", show: !!trends && (trends.rising.length > 0 || trends.falling.length > 0) },
    { id: "site-decks", label: "Site Decks", show: true },
  ].filter((t) => t.show);

  // The hero's jump row: the sections people most want, in plain words. Top and new cards only exist
  // when EDHREC data loaded (they sit inside that block), so they go by the same checks as the tabs.
  const quickLinks = [
    { id: "most-played", label: "Top cards", show: !!edhrec && topCards.length > 0 },
    { id: "new-cards", label: "New cards", show: !!edhrec && newCards.length > 0 },
    { id: "public-decks", label: "Decklists", show: !!edhrecDecks && edhrecDecks.length > 0 },
    { id: "site-decks", label: siteDecks.length > 0 ? `${SITE.name} decks (${siteDecks.length})` : `${SITE.name} decks`, show: true },
  ].filter((l) => l.show);

  return (
    <>
    <ArtBand art={card.image_uris?.art_crop ?? card.card_faces?.[0]?.image_uris?.art_crop} colors={card.color_identity}>
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-6">
      <Link href="/commanders" className="text-xs text-[#cdbf9e] underline hover:text-[#f5ecd6]">
        ← Back to Commanders
      </Link>

      <div className="mt-6 flex flex-col gap-8 sm:flex-row">
        <div className="w-full max-w-xs shrink-0">
          {img && partnerCard && partnerImg ? (
            <div className="card-frame relative aspect-[5/7] w-full overflow-hidden bg-surface-raised">
              <CardSelectButton
                card={scryfallCardToDeckCard(card)}
                partner={scryfallCardToDeckCard(partnerCard)}
              />
              <PartnerCardStack
                cardName={card.name}
                cardImg={img}
                partnerName={partnerCard.name}
                partnerImg={partnerImg}
                sizes="320px"
              />
            </div>
          ) : (
            img && (
              <div className="card-frame relative overflow-hidden">
                <CardSelectButton card={scryfallCardToDeckCard(card)} pickKind={partnerKindOf(card)} />
                <Image
                  src={img}
                  alt={card.name}
                  width={480}
                  height={670}
                  className="w-full"
                  priority
                />
              </div>
            )
          )}
          {partnerCard && partnerImg && (
            <p className="mt-1.5 text-center text-xs text-[#cdbf9e]">
              Partners with{" "}
              <Link
                href={`/decks/${encodeURIComponent(partnerCard.name)}`}
                className="text-gold-bright underline"
              >
                {partnerCard.name}
              </Link>
            </p>
          )}
          {cardArtist(card) && (
            <p className="mt-1.5 text-center text-[10px] text-[#a99c7c]">
              Art by {cardArtist(card)}
            </p>
          )}
        </div>

        <div className="flex-1">
          <h1 className="font-display text-4xl font-semibold leading-tight text-[#f5ecd6] sm:text-5xl">{card.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[#cdbf9e]">
            {card.type_line}
            <ManaCost cost={card.mana_cost} className="text-base" />
          </p>
          <div className="mt-3">
            <ManaPips colors={card.color_identity} />
          </div>
          {card.oracle_text && (
            <p className="mt-4 max-w-prose whitespace-pre-line text-[15px] leading-relaxed text-[#e9dfc6]">
              <ManaText text={card.oracle_text} />
            </p>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/deck-builder?commander=${encodeURIComponent(card.name)}`}
              className="rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-black hover:bg-[#d4a23e]"
            >
              Build a deck with {card.name}
            </Link>
          </div>
          {/* Most visitors read the hero and leave without seeing what's further down. A short row of
              jump links shows at a glance that there are top cards and real decks below, plus a way on
              to other commanders. Only sections this page actually renders are listed. */}
          <nav aria-label="On this page" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            {quickLinks.map((l) => (
              <a key={l.id} href={`#${l.id}`} className="text-[#cdbf9e] underline hover:text-[#f5ecd6]">
                {l.label}
              </a>
            ))}
            <Link href="/commanders" className="text-[#cdbf9e] underline hover:text-[#f5ecd6]">
              More commanders →
            </Link>
          </nav>
        </div>
      </div>
    </div>
    </ArtBand>
    <div className="mx-auto max-w-5xl px-4 pb-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
              { "@type": "ListItem", position: 2, name: "Commanders", item: `${SITE.url}/commanders` },
              { "@type": "ListItem", position: 3, name: card.name, item: `${SITE.url}/decks/${encodeURIComponent(card.name)}` },
            ],
          }).replace(/</g, "\\u003c"),
        }}
      />
      {edhrec && (
        <CommanderGuide
          name={card.name}
          identity={card.color_identity}
          typeLine={card.type_line}
          edhrec={edhrec}
          mostPlayed={mostPlayed}
          siteDecks={siteDecks.length}
        />
      )}

      {edhrec ? (
        <>
          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="card-frame p-4">
              <h3 className="mb-3 text-sm font-semibold text-gold-bright">
                Average Card Type Breakdown
              </h3>
              <CardTypeChart counts={edhrec.typeCounts} />
            </div>
            <div className="card-frame p-4">
              <h3 className="mb-3 text-sm font-semibold text-gold-bright">
                Average Mana Curve
              </h3>
              {curveTotal > 0 ? (
                <ManaCurveChart curve={manaCurve} />
              ) : (
                <p className="text-sm text-muted">Not enough data.</p>
              )}
            </div>
          </div>

          <SectionJumpDrawer tabs={jumpTabs} />

          {topCards.length > 0 && (
            <div id="most-played" className="mt-8 scroll-mt-28">
              <h2 className="mb-4 text-xl font-bold text-foreground">
                Top Cards With {card.name}
              </h2>
              <p className="mb-4 -mt-2 text-xs text-muted">
                The cards played most with {card.name.split(",")[0]}, mana rocks and lands aside. Browse
                by type below.
              </p>
              <CardGrid cards={topCards} byName={byName} />
            </div>
          )}

          {newCards.length > 0 && (
            <div id="new-cards" className="mt-10 scroll-mt-28">
              <h2 className="mb-4 text-xl font-bold text-foreground">New Cards</h2>
              <CardGrid cards={newCards} byName={byName} />
            </div>
          )}

          {typeSections.map((section) => (
            <div key={section.tag} id={section.tag} className="mt-10 scroll-mt-28">
              <h2 className="mb-4 text-xl font-bold text-foreground">
                {section.label} ({section.cardviews.length})
              </h2>
              <CardGrid cards={section.cardviews} byName={byName} />
            </div>
          ))}

          <p className="mt-6 text-[10px] text-muted">
            Play-rate data via EDHREC. Card images and prices via Scryfall.
          </p>
        </>
      ) : (
        <p className="mt-12 text-sm text-muted">
          EDHREC stats aren&apos;t available for {card.name} right now.
        </p>
      )}

      {edhrecDecks && edhrecDecks.length > 0 && (
        <div id="public-decks" className="mt-12 scroll-mt-28">
          <h2 className="mb-4 text-xl font-bold text-foreground">
            Public Decks with {card.name}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {edhrecDecks.map((d) => (
              <PublicDeckCard key={d.urlhash} deck={d} source={deckSources.get(d.urlhash) ?? null} />
            ))}
          </div>
          <p className="mt-2 text-[10px] text-muted">
            Real decks submitted by their original builders on Moxfield, Archidekt, and other
            deck sites — click through to credit and see the full list.
          </p>
        </div>
      )}

      {trends && <RisingFalling commander={card.name} trends={trends} />}

      <div id="site-decks" className="mt-12 scroll-mt-28">
        <h2 className="mb-4 text-xl font-bold text-foreground">
          Decks built with {card.name} on {SITE.name} ({siteDecks.length})
        </h2>
        {siteDecks.length === 0 ? (
          <p className="text-sm text-muted">
            No {SITE.name} decks yet — be the first to build and publish one.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {siteDecks.map((deck) => {
              const cards: DeckCard[] = JSON.parse(deck.cards);
              const size = cards.reduce((s, c) => s + c.quantity, 0) + 1;
              const author = authorName(deck.owner.name);
              return (
                <Link
                  key={deck.id}
                  href={`/decks/view/${deck.id}`}
                  className="card-frame flex flex-col gap-1 p-4 transition-colors hover:border-gold"
                >
                  <h3 className="font-semibold text-foreground">{deck.name}</h3>
                  <p className="text-xs text-muted">
                    by {author}<SupporterBadge tier={deck.owner.tier} /> · {size}/100 cards
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {edhrec && (
        <CommanderFaq
          name={card.name}
          identity={card.color_identity}
          edhrec={edhrec}
          mostPlayed={mostPlayed}
        />
      )}
    </div>
    </>
  );
}
