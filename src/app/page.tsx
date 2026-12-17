import Link from "next/link";
import CommanderSpotlight from "@/components/CommanderSpotlight";
import ForgeHero from "@/components/forge3d/ForgeHero";
import Reveal from "@/components/fx/Reveal";
import { db } from "@/lib/db";
import { SHOP_ENABLED } from "@/lib/features";
import { auth } from "@/auth";
import WelcomeBack from "@/components/WelcomeBack";
import StarterDecks from "@/components/StarterDecks";
import MobileStartBar from "@/components/MobileStartBar";
import ChallengeBanner, { type LiveChallenge } from "@/components/ChallengeBanner";
import { challengePhase, fmtDay } from "@/lib/community";
import type { Metadata } from "next";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Personal for signed-in players (welcome back, starter decks), so it renders per visit.

const features = [
  {
    href: "/commanders",
    title: "Commanders",
    desc: "Browse every legal commander by color identity, tribe, and archetype.",
    status: "live",
  },
  {
    href: "/decks",
    title: "Decks",
    desc: "See decks other players have built around any commander.",
    status: "live",
  },
  {
    href: "/deck-builder",
    title: "Deck Builder",
    desc: "Build and save your own 100-card singleton deck.",
    status: "live",
  },
  {
    href: "/commander-deck-building-guide",
    title: "Deck Building Guide",
    desc: "New to Commander? Build your first deck in six steps, with a proven template.",
    status: "live",
  },
  {
    href: "/prices",
    title: "Card Prices",
    desc: "Daily prices with week, month and year graphs, and a watchlist for the cards you want.",
    status: "live",
  },
  {
    href: "/play",
    title: "Play with Friends",
    desc: "A virtual tabletop to play Commander online in real time.",
    status: "live",
  },
  {
    href: "/packs",
    title: "Open Packs",
    desc: "Rip virtual booster packs from any set — animated pulls, real prices, your best hits.",
    status: "live",
  },
  {
    href: "/proxies",
    title: "Proxies",
    desc: "Playtest before you buy: free print-at-home proxy sheets at real card size.",
    status: "live",
  },
  {
    href: "/store",
    title: "Store",
    desc: "Sleeves, playmats, deck boxes, dice, and more.",
    status: SHOP_ENABLED ? "live" : "soon",
  },
];

/** "newest 2 h ago" for a deck shared in the last 3 days, otherwise nothing. */
function freshness(at: Date | undefined): string | undefined {
  if (!at) return undefined;
  const mins = Math.floor((Date.now() - at.getTime()) / 60000);
  if (mins < 0 || mins >= 3 * 24 * 60) return undefined;
  if (mins < 60) return mins < 2 ? "newest just now" : `newest ${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `newest ${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `newest ${days} day${days === 1 ? "" : "s"} ago`;
}

export default async function Home() {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const [decks, members, mine, newest] = await Promise.all([
    db.deck.count({ where: { isPublic: true } }).catch(() => 0),
    db.user.count().catch(() => 0),
    userId ? db.deck.count({ where: { ownerId: userId } }).catch(() => 0) : Promise.resolve(0),
    db.deck.findFirst({ where: { isPublic: true }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }).catch(() => null),
  ]);
  const stats = [
    // Counts appear only once they're big enough to reassure; a tiny number puts people off.
    // A bare number says little, so it gets context: who made them, and how fresh the newest is.
    // "Newest ... ago" only shows while it's under 3 days old; an old date would say the opposite.
    ...(decks >= 100 ? [{ label: "Decks shared by players", value: decks.toLocaleString(), note: freshness(newest?.createdAt) }] : []),
    ...(members >= 250 ? [{ label: "Players", value: members.toLocaleString() }] : []),
  ];
  // The ready-made deck row only shows for signed-out visitors and players with no decks yet.
  const showStarters = (!userId || mine === 0) && decks > 0;

  // Live Forge Challenges, surfaced as a home-page notification instead of a top-nav tab.
  const challengeRows = await db.challenge
    .findMany({ orderBy: { submitUntil: "desc" }, take: 6 })
    .catch(() => []);
  const PHASE_LABEL: Record<string, string> = { submitting: "Entries open", judging: "Picking finalists", voting: "Voting now" };
  const liveChallenges: LiveChallenge[] = challengeRows
    .map((c) => ({ c, phase: challengePhase(c) }))
    .filter((x) => x.phase !== "done")
    .map(({ c, phase }) => ({
      slug: c.slug,
      title: c.title,
      phaseLabel: PHASE_LABEL[phase] ?? "Live now",
      deadline: fmtDay(phase === "submitting" ? c.submitUntil : c.voteUntil),
      isSubmitting: phase === "submitting",
    }));

  return (
    <>
      <ChallengeBanner challenges={liveChallenges} signedIn={!!userId} />
      {userId && mine > 0 && <WelcomeBack userId={userId} name={session?.user?.name} />}
      <ForgeHero stats={stats} starterDecks={showStarters} />
      <MobileStartBar />
      {showStarters && <StarterDecks signedIn={!!userId} title={userId ? "Your first deck is one click away" : undefined} />}
      <CommanderSpotlight />
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
        <h2 className="mb-6 font-display text-3xl font-semibold text-foreground">Everything in the forge</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Things that aren't open yet (the store and proxies) stay off the home page. */}
          {features.filter((f) => f.status !== "soon").map((f, i) => (
            <Reveal key={f.href} delay={i * 70} className="flex">
            <Link
              href={f.href}
              className="card-frame group relative flex w-full flex-col gap-2 p-5 transition-all hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_12px_30px_-18px_rgba(124,88,20,0.6)]"
            >
              {f.status === "soon" && (
                <span className="absolute right-4 top-4 rounded-full bg-surface-raised px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                  Coming soon
                </span>
              )}
              <h3 className="text-lg font-semibold text-foreground">
                {f.title} <span className="inline-block text-gold transition-transform group-hover:translate-x-1">→</span>
              </h3>
              <p className="text-sm text-muted">{f.desc}</p>
            </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </>
  );
}
