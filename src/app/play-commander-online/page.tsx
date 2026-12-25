import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";

// An honest "how to play Commander online" page. People comparing online tables read guides that
// never mention /play, so this is our own answer. Every line about /play must match the code
// (src/app/play): browser-only, 2-4 players, five-letter room codes, a 30-second wait for free
// accounts, instant for Premium. No prices here, and rivals are only described, never judged.

const title = "How to play Commander online with friends — free, in your browser";
const description =
  "Want to play Commander online? Here's what Mana Forge's free browser table does, how a game works, and when a webcam tool is the better fit for your playgroup.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/play-commander-online" },
  openGraph: { images: ["/opengraph-image"], type: "article", title, description, url: "/play-commander-online" },
  twitter: { images: ["/twitter-image"], card: "summary_large_image", title, description },
};

const FACTS: { title: string; body: string }[] = [
  {
    title: "Runs in your browser",
    body: "Nothing to download or install. Open the Play page, create a room and you're at the table.",
  },
  {
    title: "Friends join with a code",
    body: "Every room gets a five-letter code. Send it to your group and they sit down. Rooms hold 2 to 4 players, and you can list yours as open so anyone can pop in.",
  },
  {
    title: "Your Mana Forge decks come with you",
    body: "Sign in and pick one of your decks. Build it here or import a list first, then draw, play cards and track life while every move shows up for the whole table.",
  },
  {
    title: "Free, with a short wait",
    body: "Free accounts wait 30 seconds before a game starts. Premium members start instantly.",
  },
];

const FITS: { title: string; body: string }[] = [
  {
    title: "A shared browser table (like Mana Forge) fits when…",
    body: "you want to play with decks you've built online, nobody has their paper cards handy, or someone at the table doesn't have a webcam.",
  },
  {
    title: "A webcam tool (like SpellTable or Convoke) fits better when…",
    body: "everyone wants to play with their own paper cards. Each player points a camera at their real battlefield, so nothing has to be built online first.",
  },
  {
    title: "A full rules engine fits better when…",
    body: "you want the game to enforce the rules for you. Mana Forge's table is a shared tabletop: like at a real table, players handle the rules themselves.",
  },
];

export default function PlayCommanderOnlinePage() {
  return (
    <>
      <PageHeader
        title="How to play Commander online"
        description="There are a few good ways to play Commander with friends who aren't in the same room. Here's what Mana Forge's free browser table does, and when another kind of tool suits your group better."
        width="max-w-5xl"
      />
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h2 className="font-display text-2xl font-semibold text-foreground">What Mana Forge&apos;s table does</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {FACTS.map((f) => (
            <div key={f.title} className="card-frame flex flex-col gap-2 p-5">
              <h3 className="font-display text-lg font-semibold text-foreground">{f.title}</h3>
              <p className="text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>

        <h2 className="mt-12 font-display text-2xl font-semibold text-foreground">Which kind of tool fits your group?</h2>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {FITS.map((f) => (
            <div key={f.title} className="rounded-xl border border-border bg-surface p-5">
              <h3 className="font-semibold text-foreground">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
          <h2 className="font-display text-2xl font-semibold text-foreground">Get your playgroup to the table</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Create a room, share the code, bring a deck. That&apos;s the whole setup.
          </p>
          <Link
            href="/play"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-gold-bright"
          >
            Start a free table →
          </Link>
          <p className="mt-3 text-xs text-muted">
            No deck yet?{" "}
            <Link href="/deck-builder" className="text-gold hover:text-gold-bright">
              Build one
            </Link>{" "}
            or{" "}
            <Link href="/import" className="text-gold hover:text-gold-bright">
              import a list
            </Link>
            .
          </p>
        </div>

        <p className="mt-8 max-w-2xl text-xs leading-relaxed text-muted">
          As of December 2026. Rooms close if our server restarts, so finish a game in one sitting. Other tools are
          named only to describe what kind of tool they are; they&apos;re great options for the groups they suit.
        </p>
      </div>
    </>
  );
}
