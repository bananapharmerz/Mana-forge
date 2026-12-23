import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { BRACKET_LISTS_UPDATED } from "@/lib/bracketLists";
import BracketCheck from "./BracketCheck";

export const metadata: Metadata = {
  title: "Commander bracket checker: paste a decklist",
  description:
    "Paste a Commander decklist and see its Game Changers, mass land denial and extra turns, plus the lowest bracket it fits. Free, no account needed.",
  alternates: { canonical: "/bracket-check" },
  openGraph: {
    images: ["/opengraph-image"],
    title: "Commander bracket checker | Mana Forge",
    description: "Paste a decklist, see which cards set its bracket. Free, no account.",
  },
};

const CHECKS = [
  ["Game Changers", "Wizards' list of cards that bump a deck up. 1-3 means Bracket 3, more means Bracket 4."],
  ["Mass land denial", "Armageddon, Blood Moon, Winter Orb and friends. Not allowed below Bracket 4."],
  ["Extra turns", "One here and there is fine from Bracket 2. Chaining them is Bracket 4."],
] as const;

// A public, no-login bracket check for people who just want to know before game night. It reuses
// the deck builder's own panel, so both always give the same answer.
export default function BracketCheckPage() {
  return (
    <>
      <PageHeader
        title="What bracket is my deck?"
        description="Paste a list from Moxfield, Archidekt, Arena or MTGO. We'll show the cards that decide its bracket, so your pod can talk about the right thing."
        width="max-w-5xl"
      />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_280px]">
        <BracketCheck />
        <aside className="flex flex-col gap-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">What we check</h2>
          {CHECKS.map(([name, how]) => (
            <div key={name}>
              <p className="text-sm font-semibold text-foreground">{name}</p>
              <p className="text-xs leading-relaxed text-muted">{how}</p>
            </div>
          ))}
          <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted">
            It&apos;s an unofficial estimate. Combos and tutors can push a deck higher, and your pod&apos;s Rule 0
            chat decides the real bracket. Land denial and extra-turn lists updated {BRACKET_LISTS_UPDATED}.
          </p>
          <p className="text-xs text-muted">
            Building already?{" "}
            <Link href="/deck-builder" className="underline hover:text-gold-bright">
              The deck builder
            </Link>{" "}
            shows the same check as you add cards.
          </p>
        </aside>
      </div>
    </>
  );
}
