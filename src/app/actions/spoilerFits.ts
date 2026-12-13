"use server";

// "Fits your decks" on a set's spoiler page: for each of the member's saved decks, a few new cards
// from the set that could slot in. Plain matching, no AI: the card has to sit inside the
// commander's colour identity and share a subtype (Elf, Vampire, Equipment, Aura...) with cards
// already in the deck. Card type alone ("Creature") never counts, or everything would match.
// Free members get their most recently edited deck; Premium gets up to 20.

import { auth } from "@/auth";
import { db } from "@/lib/db";
import type { DeckCard } from "@/lib/deckTypes";
import { getSet, cardImage, type ScryfallCard } from "@/lib/scryfall";
import { getSetCards } from "@/lib/spoilerCards";
import { hit } from "@/lib/rateLimit";

const MAX_DECKS = 20;
const PER_DECK = 5;
// Every deck plays these, so sharing one says nothing about a card.
const IGNORED = new Set(["plains", "island", "swamp", "mountain", "forest", "wastes"]);

export interface FitCard {
  name: string;
  image?: string;
  url: string;
  shared: string[]; // the subtypes it shares with the deck, most common first
}
export interface DeckFits {
  deckId: string;
  deckName: string;
  commander: string;
  cards: FitCard[];
}
export type SpoilerFitsResult =
  | { signedIn: false }
  | { signedIn: true; premium: boolean; deckCount: number; checked: number; decks: DeckFits[] };

/** The words after the dash in a type line, from every face ("Creature — Elf Druid" -> elf, druid). */
function subtypes(typeLine: string | undefined): string[] {
  if (!typeLine) return [];
  const out: string[] = [];
  for (const face of typeLine.split("//")) {
    const dash = face.indexOf("—");
    if (dash < 0) continue;
    for (const w of face.slice(dash + 1).trim().split(/\s+/)) {
      const t = w.toLowerCase();
      if (t && !IGNORED.has(t)) out.push(t);
    }
  }
  return out;
}

function cardTypeLine(c: ScryfallCard): string {
  return c.card_faces?.map((f) => f.type_line ?? "").join(" // ") || c.type_line;
}

function parse<T>(json: string | null | undefined): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

const title = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export async function getSpoilerFits(setCode: string): Promise<SpoilerFitsResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { signedIn: false };
  const empty = { signedIn: true as const, premium: false, deckCount: 0, checked: 0, decks: [] };
  if (!/^[a-z0-9]{2,6}$/i.test(setCode)) return empty;
  // Each call reads decks and the (cached) set; a member browsing sets stays far below this.
  if (!hit(`spoilerfits:${userId}`, 30, 60_000)) return empty;

  const user = await db.user.findUnique({ where: { id: userId }, select: { tier: true } });
  const premium = user?.tier === "premium";
  const deckCount = await db.deck.count({ where: { ownerId: userId } });
  if (deckCount === 0) return { ...empty, premium };

  const decks = await db.deck.findMany({
    where: { ownerId: userId },
    orderBy: { updatedAt: "desc" },
    take: premium ? MAX_DECKS : 1,
    select: { id: true, name: true, commanderName: true, commanderData: true, partnerCommanderData: true, cards: true },
  });

  const set = await getSet(setCode);
  if (!set) return { ...empty, premium, deckCount };
  const setCards = (await getSetCards(set.code)).filter((c) => !/\bBasic\b/.test(c.type_line));

  const result: DeckFits[] = [];
  for (const deck of decks) {
    const commanders = [parse<DeckCard>(deck.commanderData), parse<DeckCard>(deck.partnerCommanderData)].filter(
      (c): c is DeckCard => !!c
    );
    const identity = new Set(commanders.flatMap((c) => c.colorIdentity ?? []));
    const cards = [...commanders, ...(parse<DeckCard[]>(deck.cards) ?? [])];
    const inDeck = new Set(cards.map((c) => c.name.toLowerCase()));

    // How many cards in the deck carry each subtype (lands left out: their types are mana, not a theme).
    const typeCount = new Map<string, number>();
    for (const c of cards) {
      if (/\bLand\b/.test(c.typeLine ?? "")) continue;
      for (const t of new Set(subtypes(c.typeLine))) typeCount.set(t, (typeCount.get(t) ?? 0) + (c.quantity || 1));
    }
    if (typeCount.size === 0) continue;

    const fits: { card: FitCard; score: number }[] = [];
    for (const c of setCards) {
      if (inDeck.has(c.name.toLowerCase())) continue;
      if (!c.color_identity.every((col) => identity.has(col))) continue;
      const shared = [...new Set(subtypes(cardTypeLine(c)))].filter((t) => typeCount.has(t));
      if (shared.length === 0) continue;
      shared.sort((a, b) => (typeCount.get(b) ?? 0) - (typeCount.get(a) ?? 0));
      const score = shared.reduce((n, t) => n + (typeCount.get(t) ?? 0), 0);
      fits.push({ card: { name: c.name, image: cardImage(c), url: c.scryfall_uri, shared: shared.map(title) }, score });
    }
    if (fits.length === 0) continue;
    fits.sort((a, b) => b.score - a.score);
    result.push({
      deckId: deck.id,
      deckName: deck.name,
      commander: deck.commanderName,
      cards: fits.slice(0, PER_DECK).map((f) => f.card),
    });
  }
  return { signedIn: true, premium, deckCount, checked: decks.length, decks: result };
}
