import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { rowToDeck } from "@/lib/deckSerialize";
import { GUEST_DECK_ID } from "@/lib/guestDeckId";
import DeckEditor from "./DeckEditor";
import GuestDeckEditor from "./GuestDeckEditor";
import PriceChart from "@/app/prices/PriceChart";
import PremiumLockedPreview, { SampleValueChart } from "@/components/PremiumLockedPreview";
import { deckValueHistory } from "@/lib/prices";
import DeckSnapshotsPanel from "@/components/DeckSnapshotsPanel";
import OwnedVsNeeded from "@/components/OwnedVsNeeded";
import { computeNeeds, computeSharedShortages, type DeckNeedCard, type SharedShortage } from "@/lib/ownedList";

// The cards a stored deck row needs, read straight from its JSON columns. A broken row counts as
// empty rather than breaking the editor for the deck that's actually open.
function deckNeedCards(o: { commanderData: string; partnerCommanderData: string | null; companionData: string | null; cards: string }): DeckNeedCard[] {
  try {
    const list = [o.commanderData, o.partnerCommanderData, o.companionData]
      .filter((s): s is string => !!s)
      .map((s) => JSON.parse(s) as DeckNeedCard);
    const cards = JSON.parse(o.cards) as DeckNeedCard[];
    return [...list, ...(Array.isArray(cards) ? cards : [])].filter((c) => !!c?.name);
  } catch {
    return [];
  }
}

export default async function DeckBuilderEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // The guest deck lives in the visitor's browser, so there's nothing to load or check here.
  if (id === GUEST_DECK_ID) return <GuestDeckEditor />;

  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=/deck-builder/${id}`);

  const row = await db.deck.findUnique({ where: { id } });
  if (!row || row.ownerId !== session.user.id) notFound();

  const deck = rowToDeck(row);
  // Premium: the deck's value over time. Free members see what they'd get.
  const user = await db.user.findUnique({ where: { id: session.user.id }, select: { tier: true } });
  const premium = user?.tier === "premium";
  // Free member on their very first deck: the editor shows a one-time Premium hello once it saves.
  const firstDeck = !premium && (await db.deck.count({ where: { ownerId: session.user.id } })) === 1;
  const value = premium
    ? await deckValueHistory(
        [deck.commander, deck.partner, deck.companion, ...deck.cards]
          .filter((c): c is NonNullable<typeof c> => !!c?.scryfallId)
          .map((c) => ({ id: c.scryfallId, qty: c.quantity ?? 1 }))
      ).catch(() => null)
    : null;
  const snapshots = premium
    ? (await db.deckSnapshot.findMany({ where: { deckId: row.id }, orderBy: { createdAt: "desc" }, select: { id: true, label: true, cardCount: true, createdAt: true } })).map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))
    : [];

  // Owned-vs-needed for this deck, from the member's real-world owned-card list.
  const owned = await db.ownedCard.findMany({ where: { userId: session.user.id }, select: { nameKey: true, quantity: true } });
  const ownedMap = new Map(owned.map((o) => [o.nameKey, o.quantity]));
  const needCards = [deck.commander, deck.partner, deck.companion, ...deck.cards]
    .filter((c): c is NonNullable<typeof c> => !!c)
    .map((c) => ({ name: c.name, quantity: c.quantity, category: c.category }));
  const ownedResult = computeNeeds(needCards, ownedMap);

  // Owned cards this deck shares with the member's other decks, where the decks together need more
  // copies than are owned. One query for the other decks, only when there's an owned list at all.
  let shared: SharedShortage[] = [];
  if (ownedMap.size > 0) {
    const others = await db.deck.findMany({
      where: { ownerId: session.user.id, id: { not: row.id } },
      select: { id: true, name: true, commanderData: true, partnerCommanderData: true, companionData: true, cards: true },
    });
    shared = computeSharedShortages(
      { id: row.id, name: deck.name, cards: needCards },
      others.map((o) => ({ id: o.id, name: o.name, cards: deckNeedCards(o) })),
      ownedMap
    );
  }

  return (
    <>
      <DeckEditor initialDeck={deck} premium={premium} firstDeck={firstDeck} />
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h2 className="mb-2 font-display text-2xl font-semibold text-foreground">What this deck is worth</h2>
        {premium ? (
          value && value.current !== null ? (
            <>
              <PriceChart history={value.history} current={value.current} currentFoil={null} today={new Date().toISOString().slice(0, 10)} />
              <p className="mt-1.5 text-[11px] text-muted">As last saved. Each card&apos;s market price (TCGplayer, USD) per day.</p>
            </>
          ) : (
            <p className="text-sm text-muted">Add some cards and save; the value graph appears once they have prices.</p>
          )
        ) : (
          <PremiumLockedPreview pitch="See what this deck is worth over the last week, month and year, and get an email when its price moves.">
            <SampleValueChart />
          </PremiumLockedPreview>
        )}
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h2 className="mb-2 font-display text-2xl font-semibold text-foreground">Cards you own</h2>
        <OwnedVsNeeded result={ownedResult} hasOwnedList={ownedMap.size > 0} shared={shared} premium={premium} />
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h2 className="mb-2 font-display text-2xl font-semibold text-foreground">Versions</h2>
        <DeckSnapshotsPanel deckId={row.id} premium={premium} initial={snapshots} />
      </section>
    </>
  );
}
