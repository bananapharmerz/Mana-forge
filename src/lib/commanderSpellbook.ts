import "server-only";

// Commander Spellbook's "find my combos" — given the commander(s) and the cards in a deck, it
// returns the combos the deck has *almost* assembled (missing a piece or two), across the whole
// combo database, not just the ones EDHREC lists for the commander. Each combo also says what it
// produces ("Infinite lifeloss", …), which makes a great reason to show the player.

const API = process.env.SPELLBOOK_API_URL || "https://backend.commanderspellbook.com/find-my-combos/";

export interface SpellbookCombo {
  missing: string[]; // card names the deck doesn't have yet
  have: string[]; // combo pieces already in the deck (may include the commander)
  produces: string[]; // what the combo does, e.g. ["Infinite lifeloss"]
}

// A combo of exactly two cards, both already in the deck: the kind the bracket rules care about.
export interface TwoCardCombo {
  pieces: [string, string];
  produces: string[];
  url: string; // the combo's own page on Commander Spellbook
}

export interface DeckCombos {
  almost: SpellbookCombo[];
  twoCard: TwoCardCombo[] | null; // null = Spellbook didn't answer, so we can't say "none"
}

interface SbUse {
  card?: { name?: unknown };
  quantity?: unknown;
}
interface SbFeature {
  feature?: { name?: unknown };
}
interface SbVariant {
  id?: unknown;
  uses?: SbUse[];
  requires?: unknown[]; // extra pieces described in words, like "any sacrifice outlet"
  produces?: SbFeature[];
}

const norm = (s: string) => s.toLowerCase().trim();

function completeTwoCardCombos(variants: SbVariant[]): TwoCardCombo[] {
  const out: TwoCardCombo[] = [];
  for (const v of variants) {
    const uses = v.uses ?? [];
    // Exactly two cards, one copy of each, and nothing else needed.
    if (uses.length !== 2 || (v.requires ?? []).length > 0 || typeof v.id !== "string") continue;
    if (uses.some((u) => typeof u.quantity === "number" && u.quantity > 1)) continue;
    const [a, b] = uses.map((u) => u.card?.name);
    if (typeof a !== "string" || typeof b !== "string") continue;
    const produces = (v.produces ?? []).map((p) => p?.feature?.name).filter((n): n is string => typeof n === "string");
    out.push({ pieces: [a, b], produces, url: `https://commanderspellbook.com/combo/${encodeURIComponent(v.id)}/` });
  }
  return out;
}

// One Spellbook call answers both questions: which combos are nearly there, and which two-card
// combos the deck already holds.
export async function findDeckCombos(commanders: string[], cards: string[]): Promise<DeckCombos> {
  try {
    const body = {
      commanders: commanders.map((card) => ({ card, quantity: 1 })),
      main: cards.map((card) => ({ card, quantity: 1 })),
    };
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "mtg-hub/1.0" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return { almost: [], twoCard: null };
    const data = (await res.json()) as { results?: { included?: SbVariant[]; almostIncluded?: SbVariant[] } };
    const have = new Set([...commanders, ...cards].map(norm));

    const out: SpellbookCombo[] = [];
    for (const variant of data?.results?.almostIncluded ?? []) {
      const uses = (variant.uses ?? [])
        .map((u) => (typeof u?.card?.name === "string" ? u.card.name : null))
        .filter((n): n is string => !!n);
      if (uses.length === 0) continue;
      const missing = uses.filter((n) => !have.has(norm(n)));
      const present = uses.filter((n) => have.has(norm(n)));
      if (missing.length < 1 || missing.length > 2 || present.length < 1) continue;
      const produces = (variant.produces ?? [])
        .map((p) => (typeof p?.feature?.name === "string" ? p.feature.name : null))
        .filter((n): n is string => !!n);
      out.push({ missing, have: present, produces });
    }
    const included = data?.results?.included;
    return { almost: out, twoCard: included ? completeTwoCardCombos(included) : null };
  } catch {
    return { almost: [], twoCard: null };
  }
}
