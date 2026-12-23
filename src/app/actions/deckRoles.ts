"use server";

import { getCardsByNames } from "@/lib/scryfall";
import { cardRoles, type DeckRole } from "@/lib/deckRoles";
import { clientIp, hit } from "@/lib/rateLimit";

const MAX_NAMES = 120;

// Role tags for the Deck health strip, keyed by the card name as asked. Card text comes from the
// shared card cache, so a typical deck costs Scryfall nothing; the browser also remembers answers
// and only asks again for cards it hasn't seen. Returns null when rate-limited.
export async function getCardRoles(names: unknown): Promise<Record<string, DeckRole[]> | null> {
  if (!Array.isArray(names)) return {};
  const wanted = [
    ...new Set(names.filter((n): n is string => typeof n === "string" && n.length > 0 && n.length <= 150)),
  ].slice(0, MAX_NAMES);
  if (wanted.length === 0) return {};
  const ip = await clientIp();
  if (!hit(`deck-roles:${ip}`, 120, 10 * 60 * 1000)) return null;

  const cards = await getCardsByNames(wanted);
  const byName = new Map<string, DeckRole[]>();
  for (const c of cards) {
    const roles = cardRoles(c);
    byName.set(c.name.toLowerCase(), roles);
    for (const f of c.card_faces ?? []) if (!byName.has(f.name.toLowerCase())) byName.set(f.name.toLowerCase(), roles);
  }
  const out: Record<string, DeckRole[]> = {};
  for (const n of wanted) {
    const k = n.toLowerCase();
    const roles = byName.get(k) ?? byName.get(k.split(" // ")[0]);
    if (roles) out[n] = roles;
  }
  return out;
}
