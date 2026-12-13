import { searchCards, type ScryfallCard } from "@/lib/scryfall";

// Pull the full set, newest previews first. Scryfall pages 175 cards at a time; cap at 5 pages
// (875 cards) so even the biggest set is covered without hammering the API. Shared by the spoiler
// page and the "Fits your decks" strip, so both read the same (cached) Scryfall pages.
export async function getSetCards(code: string): Promise<ScryfallCard[]> {
  const out: ScryfallCard[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await searchCards(`e:${code} unique:cards`, {
      order: "spoiled",
      dir: "desc",
      page,
      unique: "cards",
    }).catch(() => null);
    if (!res || res.data.length === 0) break;
    out.push(...res.data);
    if (!res.has_more) break;
  }
  return out;
}
