// Rough "what job does this card do" tags for the Deck health strip in the deck builder.
// Read from the card's rules text with a handful of patterns, so it's an estimate: odd wordings
// and cards that do several things can be miscounted. Pure text handling, no network, easy to test.

export type DeckRole = "ramp" | "draw" | "removal" | "wipe";
export const DECK_ROLES: readonly DeckRole[] = ["ramp", "draw", "removal", "wipe"];

const NUM = "(?:a|an|one|two|three|four|five|six|seven|x|that many|an additional)";

const RAMP = [
  /\badd \{[wubrgcx0-9]\}/, // mana rocks, dorks and rituals
  /\badd (?:one|two|three|x) mana\b/,
  /\badd [^.]*mana of any (?:one )?colou?r/,
  // Cultivate, Rampant Growth, Farseek, Nature's Lore: fetching lands (by name or type) into play.
  /search your library for [^.]*\b(?:land|plains|island|swamp|mountain|forest)\b[^.]*onto the battlefield/,
  /put (?:a|an|up to one|up to two) (?:basic )?land cards? [^.]*onto the battlefield/,
  /you may play (?:an|two) additional lands?/,
  /\bcreate (?:a|one|two|three|x) treasure tokens?/,
];

const DRAW = [
  new RegExp(`\\bdraws? ${NUM} cards?\\b`),
  /\bdraws? cards equal to\b/,
  /exile the top [^.]*cards? of your library[^.]*\. [^.]*you may (?:play|cast)/, // "impulse" draw
];

// Mass effects first: a card that wipes the board isn't also counted as spot removal.
const WIPE = [
  /\b(?:destroy|exile) all (?:other )?(?:creatures|nonland permanents|permanents|artifacts|enchantments|planeswalkers|nonland)/,
  /\breturn all (?:other )?(?:creatures|nonland permanents|permanents)[^.]* to (?:their|its) owners?'? hands?/,
  /\bdestroy each (?:other )?(?:artifact|creature|nonland permanent|permanent)/, // Pernicious Deed
  /\b(?:all|each) (?:other )?creatures? gets? -(?:\d+|x)\/-(?:\d+|x)/, // Toxic Deluge
  /\bcreatures (?:your opponents control|target player controls) get -\d+\/-\d+/, // Massacre Wurm
  /\bdeals? (?:\d+|x) damage to each (?:other )?creature/,
  /\beach (?:player|opponent) sacrifices (?:all|three|two)? ?(?:creatures|nonland permanents)/,
];

const REMOVAL = [
  /\b(?:destroy|exile) target (?:\w+ )?(?:creature|artifact|enchantment|planeswalker|permanent|battle)(?! you control)/,
  /\bexile target (?:nonland|noncreature|nonartifact) permanent/,
  /\bcounter target (?:\w+ )?spell/,
  /\bthe owner of target (?:\w+ )?permanent shuffles it/, // Chaos Warp
  /\breturn target (?:\w+ )?(?:creature|permanent)(?! you control)[^.]* to (?:its|their) owner's hand/,
  /\bdeals? (?:\d+|x) damage to (?:any target|target (?:creature|planeswalker))/,
  /\btarget (?:player|opponent) sacrifices (?:a|an) (?:creature|attacking creature|nonland permanent)/,
  /\btarget creature (?:an opponent controls )?gets -(?:\d+|x)\/-(?:\d+|x)/,
  /\bfights? target creature(?! you control)/,
];

export interface RoleCardLike {
  type_line?: string;
  oracle_text?: string;
  card_faces?: { oracle_text?: string }[];
}

export function cardRoles(card: RoleCardLike): DeckRole[] {
  const text = (card.oracle_text ?? (card.card_faces ?? []).map((f) => f.oracle_text ?? "").join("\n")).toLowerCase();
  if (!text) return [];
  // Lands that tap for mana aren't "ramp": the strip counts lands on their own.
  const isLand = /\bland\b/i.test((card.type_line ?? "").split(" // ")[0]);
  const roles: DeckRole[] = [];
  if (!isLand && RAMP.some((r) => r.test(text))) roles.push("ramp");
  // "Whenever an opponent draws a card" (Smothering Tithe) is a trigger, not card draw for you.
  const drawText = text.replace(/whenever an? (?:opponent|player) draws (?:a|their \w+) cards?/g, "");
  if (DRAW.some((r) => r.test(drawText))) roles.push("draw");
  if (WIPE.some((r) => r.test(text))) roles.push("wipe");
  else if (REMOVAL.some((r) => r.test(text))) roles.push("removal");
  return roles;
}

// Rule-of-thumb ranges for a 100-card Commander deck. Loose on purpose: a turbo deck and a
// battlecruiser deck want different numbers, so the strip only nudges, it never says "wrong".
export const ROLE_RANGES: Record<DeckRole | "land", [number, number]> = {
  land: [34, 38],
  ramp: [8, 12],
  draw: [8, 12],
  removal: [6, 10],
  wipe: [1, 4],
};
