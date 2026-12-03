"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Ember from "@/components/Ember";
import PremiumThanks from "@/components/PremiumThanks";
import PremiumFlame from "@/components/PremiumFlame";
import {
  createPremiumCheckoutSession,
  createBillingPortalSession,
  getMyTier,
  getPriceAlerts,
  getFriendOffer,
  getTrialOffer,
  setPriceAlerts,
} from "@/app/actions/premium";
import { BOX_PACKS, FREE_PACK_RIPS, FREE_PRICE_ALERTS, FREE_TIER_DECK_LIMIT, PREMIUM_PACK_RIPS, PREMIUM_PLANS, PREMIUM_VAT_NOTE, TRIAL_DAYS, planPrice, type PremiumPlan } from "@/lib/tier";
import { SITE } from "@/lib/site";

type Benefit = { feature: string; free: string; premium: string };

// The reasons people actually pay come first; ten rows of equal weight buried them. The rest
// fold away under "Show all perks" (a plain <details>, so it opens without JavaScript too).
const TOP_BENEFITS: Benefit[] = [
  { feature: "Build without a deck limit", free: "Up to 10 decks", premium: "Unlimited decks" },
  { feature: "A clean, ad-free site", free: "Ads across the site", premium: "No ads, anywhere" },
  { feature: "Catch a card before it spikes", free: `${FREE_PRICE_ALERTS} cards watched`, premium: "Every card, plus weekly deck moves" },
  { feature: "See what your deck is worth", free: "—", premium: "Week, month and year, in the builder" },
  { feature: "Never lose a good version", free: "—", premium: "Save, compare and restore any version" },
];

const MORE_BENEFITS: Benefit[] = [
  { feature: "Jump straight into a game", free: "30s wait", premium: "Instant" },
  { feature: "Cheaper swaps for cards in your deck", free: "Build a budget deck in Deck Doctor", premium: "Per-card upgrade picks in the builder" },
  // Proxy printing is switched off with the store (see lib/site.ts), and we only list perks
  // people can actually use today. It comes back on its own when the shop is switched on.
  ...(process.env.NEXT_PUBLIC_SHOP_ENABLED === "1"
    ? [{ feature: "Print proxies to playtest", free: "Print-at-home PDF, card by card", premium: "Print a whole deck in one click, with double-faced backs" }]
    : []),
  { feature: "Rip more packs", free: `${FREE_PACK_RIPS} packs a day`, premium: `${PREMIUM_PACK_RIPS} a day, plus a ${BOX_PACKS}-pack booster box every week` },
  { feature: "Back the site you use", free: "—", premium: "Supporter badge on your public decks" },
];

const ALL_BENEFITS_COUNT = TOP_BENEFITS.length + MORE_BENEFITS.length;

function BenefitRows({ rows }: { rows: Benefit[] }) {
  return (
    <>
      {rows.map((b, i) => (
        <tr key={b.feature} className="border-t border-border">
          <th scope="row" className="p-3 text-left font-medium text-foreground">{b.feature}</th>
          <td className="p-3 text-muted">
            {b.free === "—" ? (
              <span className="text-red-700/70"><span aria-hidden>✕ </span>Not included</span>
            ) : (
              b.free
            )}
          </td>
          <td className={`border-x-2 border-gold bg-gold/10 p-3 font-medium text-foreground ${i === rows.length - 1 ? "border-b-2" : ""}`}>
            <span aria-hidden className="text-emerald-700">✓ </span>
            {b.premium}
          </td>
        </tr>
      ))}
    </>
  );
}

// Same three columns as the main table, so the folded rows line up underneath it.
function BenefitCols() {
  return (
    <colgroup>
      <col className="w-[38%]" />
      <col className="w-[27%]" />
      <col className="w-[35%]" />
    </colgroup>
  );
}

export default function PremiumPage() {
  const { status } = useSession();
  const [fetchedTier, setTier] = useState<string | null | undefined>(undefined);
  // Signed out means no tier; signed in shows whatever the server returned (undefined while loading).
  const tier = status === "unauthenticated" ? null : fetchedTier;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [startNow, setStartNow] = useState(false);
  // The button stays clickable: a greyed-out button that does nothing on tap loses people who
  // don't spot the box. Tapping it without the tick points at the box instead.
  const [needTick, setNeedTick] = useState(false);
  const [plan, setPlan] = useState<PremiumPlan>("year");

  // One slow change after a pause catches the eye without shouting: about 6 seconds in, Ember's
  // flame brightens over 2 seconds and stays that way. Once per page view, no shake or pulse, and
  // nothing at all for people who asked for reduced motion. Nothing is stored for it.
  const [emberGlow, setEmberGlow] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setEmberGlow(true), 6000);
    return () => clearTimeout(t);
  }, []);

  const [alerts, setAlerts] = useState<boolean | null>(null);
  const [fetchedTrial, setTrial] = useState(false);
  const [friend, setFriend] = useState<{ percent: number; months: number } | null>(null);
  // Everyone signing up fresh gets the trial; signed-in members only if they've never subscribed.
  const trial = status === "unauthenticated" ? true : fetchedTrial;

  useEffect(() => {
    if (status !== "authenticated") return;
    getMyTier().then(setTier);
    getPriceAlerts().then(setAlerts);
    getTrialOffer().then(setTrial);
    getFriendOffer().then(setFriend);
  }, [status]);

  async function handleUpgrade() {
    if (!startNow) {
      setNeedTick(true);
      document.getElementById("premium-consent")?.focus();
      return;
    }
    setLoading(true);
    setError(null);
    setNotConfigured(false);
    const result = await createPremiumCheckoutSession(startNow, plan);
    if (!result.ok) {
      setError(result.error);
      setNotConfigured(!result.configured);
      setLoading(false);
      return;
    }
    window.location.href = result.url;
  }

  async function handleManageBilling() {
    setLoading(true);
    setError(null);
    const result = await createBillingPortalSession();
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    window.location.href = result.url;
  }

  const isPremium = tier === "premium";

  return (
    <>
      <PageHeader
        title={`${SITE.name} Premium`}
        description={`Build without the 10-deck cap, play with no ads and no waiting, and see what every card in your deck is worth — and when it moves. Free for ${TRIAL_DAYS} days.`}
        width="max-w-5xl"
      >
        <span
          className={`hidden transition-[filter] duration-[2000ms] ease-out motion-reduce:transition-none sm:block ${
            emberGlow ? "brightness-125 drop-shadow-[0_0_18px_rgba(255,138,61,0.55)]" : ""
          }`}
        >
          <Ember mood="hyped" size={130} className="block" title="Ember, excited about Premium" />
        </span>
      </PageHeader>
      <PremiumThanks trialDays={TRIAL_DAYS} />
      {/* On phones the comparison table comes first and pushes the plan picker a long way down,
          so half the visitors left before seeing it. This only jumps to it; the plans, prices,
          consent tick and order button all stay in the plan box. Only promise "free" to people
          who'd actually get the trial. */}
      {!isPremium && (
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:hidden">
          <a
            href="#choose-plan"
            className="inline-flex items-center gap-1 text-sm font-semibold text-gold-bright underline-offset-4 hover:underline"
          >
            {trial ? `Try Premium free for ${TRIAL_DAYS} days` : "See the plans"}
            <span aria-hidden>↓</span>
          </a>
        </div>
      )}
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Free and Premium compared" className="min-w-0">
          <h2 className="font-display text-2xl font-semibold text-foreground">Free vs Premium</h2>
          <div className="mt-4 overflow-hidden rounded-xl border border-border">
            <table className="w-full table-fixed border-collapse text-sm">
              <caption className="sr-only">What the free account and Premium include</caption>
              <BenefitCols />
              <thead>
                <tr>
                  <th scope="col" className="bg-surface p-3 text-left align-bottom text-xs font-semibold uppercase tracking-wide text-muted">Feature</th>
                  <th scope="col" className="bg-surface p-3 text-left align-bottom">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-muted">Free</span>
                    <span className="block font-display text-xl font-semibold text-foreground">€0</span>
                  </th>
                  <th scope="col" className="border-x-2 border-t-2 border-gold bg-gold/15 p-3 text-left align-bottom">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-gold-bright">Premium</span>
                    <span className="block font-display text-xl font-semibold text-foreground">
                      {planPrice("month")}<span className="text-xs font-normal text-muted">/mo</span>
                    </span>
                    <span className="block text-[11px] font-normal text-muted">{TRIAL_DAYS} days free</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <BenefitRows rows={TOP_BENEFITS} />
              </tbody>
            </table>
          </div>
          {MORE_BENEFITS.length > 0 && (
            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-sm font-semibold text-gold-bright underline-offset-4 hover:underline">
                <span className="group-open:hidden">Show all {ALL_BENEFITS_COUNT} perks</span>
                <span className="hidden group-open:inline">Show fewer perks</span>
              </summary>
              <div className="mt-3 overflow-hidden rounded-xl border border-border">
                <table className="w-full table-fixed border-collapse text-sm">
                  <caption className="sr-only">More of what Premium includes</caption>
                  <BenefitCols />
                  <tbody>
                    <BenefitRows rows={MORE_BENEFITS} />
                  </tbody>
                </table>
              </div>
            </details>
          )}
          <p className="mt-4 text-xs text-muted">{PREMIUM_VAT_NOTE} Card names and images stay free for everyone.</p>
        </section>

        <aside id="choose-plan" className="card-frame h-fit min-w-0 scroll-mt-20 p-5 lg:sticky lg:top-6">
          <h2 className="font-display text-2xl font-semibold text-foreground">{isPremium ? "Your plan" : "Choose a plan"}</h2>
        {tier === undefined && status !== "unauthenticated" && (
          <div className="mt-3">
            <div className="mb-3 grid grid-cols-2 gap-2" aria-hidden>
              {(Object.keys(PREMIUM_PLANS) as PremiumPlan[]).map((k) => (
                <div key={k} className={`relative rounded-xl border p-3 ${k === "year" ? "border-gold bg-gold/10" : "border-border"}`}>
                  {PREMIUM_PLANS[k].note && (
                    <span className="absolute -top-2 right-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-black">{PREMIUM_PLANS[k].note}</span>
                  )}
                  <span className="block text-xs text-muted">{PREMIUM_PLANS[k].label}</span>
                  <span className="block text-lg font-bold text-foreground">
                    {planPrice(k)}
                    <span className="text-xs font-normal text-muted">{PREMIUM_PLANS[k].per}</span>
                  </span>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-muted">Checking your account…</p>
          </div>
        )}

        {status === "unauthenticated" && (
          <div className="mt-3">
            <div className="mb-4 grid grid-cols-2 gap-2">
              {(Object.keys(PREMIUM_PLANS) as PremiumPlan[]).map((k) => (
                <div key={k} className={`relative rounded-xl border p-3 ${k === "year" ? "border-gold bg-gold/10" : "border-border"}`}>
                  {PREMIUM_PLANS[k].note && (
                    <span className="absolute -top-2 right-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-black">{PREMIUM_PLANS[k].note}</span>
                  )}
                  <span className="block text-xs text-muted">{PREMIUM_PLANS[k].label}</span>
                  <span className="block text-lg font-bold text-foreground">
                    {planPrice(k)}
                    <span className="text-xs font-normal text-muted">{PREMIUM_PLANS[k].per}</span>
                  </span>
                </div>
              ))}
            </div>
            <Link
              href="/signup?callbackUrl=/premium"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-premium px-8 py-3 text-center text-sm font-semibold text-premium-fg hover:brightness-110"
            >
              {/* Premium's ember colour. The Stripe order button further down stays as it is on purpose. */}
              <PremiumFlame />
              Start your {TRIAL_DAYS}-day free trial
            </Link>
            <p className="mt-2 text-center text-xs text-muted">
              Free account first, then {TRIAL_DAYS} days of Premium on us. Cancel before it ends and you pay nothing.
            </p>
            <p className="mt-1 text-center text-xs text-muted">
              Already have an account? <Link href="/login?callbackUrl=/premium" className="underline hover:text-gold-bright">Sign in</Link>
            </p>
          </div>
        )}

        {status === "authenticated" && tier !== undefined && (
          <div className="mt-2">
            {isPremium ? (
              <>
                <p className="mb-4 text-sm font-medium text-gold-bright">
                  You&apos;re on Premium. Thanks for supporting {SITE.name}!
                </p>
                {alerts !== null && (
                  <label className="mb-4 flex items-center justify-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      checked={alerts}
                      onChange={async (e) => setAlerts(await setPriceAlerts(e.target.checked))}
                    />
                    Email me price alerts (watchlist targets and big weekly moves in my decks)
                  </label>
                )}
                <button
                  onClick={handleManageBilling}
                  disabled={loading}
                  className="rounded-lg border border-border px-6 py-3 text-sm font-semibold text-foreground hover:border-gold disabled:opacity-50"
                >
                  {loading ? "Loading..." : "Manage Billing"}
                </button>
                <p className="mt-3 text-xs">
                  <Link href="/cancel" className="text-muted underline hover:text-gold-bright">Cancel subscription</Link>
                </p>
              </>
            ) : (
              <>
              <div className="mb-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Plan">
                {(Object.keys(PREMIUM_PLANS) as PremiumPlan[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={plan === k}
                    onClick={() => setPlan(k)}
                    className={`relative rounded-xl border p-3 text-left transition-colors ${plan === k ? "border-gold bg-gold/10" : "border-border hover:border-gold/60"}`}
                  >
                    {PREMIUM_PLANS[k].note && (
                      <span className="absolute -top-2 right-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-black">{PREMIUM_PLANS[k].note}</span>
                    )}
                    <span className="block text-xs text-muted">{PREMIUM_PLANS[k].label}</span>
                    <span className="block text-lg font-bold text-foreground">
                      {planPrice(k)}
                      <span className="text-xs font-normal text-muted">{PREMIUM_PLANS[k].per}</span>
                    </span>
                  </button>
                ))}
              </div>
              <label className={`mb-4 flex items-start gap-2 rounded-lg text-left text-xs text-muted ${needTick && !startNow ? "p-2 ring-2 ring-gold" : ""}`}>
                <input
                  id="premium-consent"
                  type="checkbox"
                  checked={startNow}
                  onChange={(e) => {
                    setStartNow(e.target.checked);
                    if (e.target.checked) setNeedTick(false);
                  }}
                  className="mt-0.5 accent-[var(--color-gold)]"
                />
                {trial ? (
                <span>
                  Start my {TRIAL_DAYS}-day free trial now. After it, Premium costs {planPrice(plan)}
                  {PREMIUM_PLANS[plan].per} and renews every {PREMIUM_PLANS[plan].interval} until I{" "}
                  <Link href="/cancel" className="underline hover:text-gold-bright">cancel</Link>. Cancelling before the
                  trial ends costs nothing. I understand that my 14-day right of withdrawal ends once Premium starts. See the{" "}
                  <Link href="/legal/widerruf" className="underline hover:text-gold-bright">Right of withdrawal</Link> and{" "}
                  <Link href="/legal/terms" className="underline hover:text-gold-bright">Terms</Link>.
                </span>
                ) : (
                <span>
                  Start Premium straight away. I understand that my 14-day right of withdrawal ends once
                  Premium starts. It renews every {PREMIUM_PLANS[plan].interval} and I can{" "}
                  <Link href="/cancel" className="underline hover:text-gold-bright">cancel any time</Link>; I keep
                  Premium until the end of the {PREMIUM_PLANS[plan].interval} I paid for. See the{" "}
                  <Link href="/legal/widerruf" className="underline hover:text-gold-bright">Right of withdrawal</Link> and{" "}
                  <Link href="/legal/terms" className="underline hover:text-gold-bright">Terms</Link>.
                </span>
                )}
              </label>
              <button
                onClick={handleUpgrade}
                disabled={loading}
                className="w-full rounded-lg bg-gold px-8 py-3 text-sm font-semibold text-black hover:bg-gold-bright disabled:opacity-50"
              >
                {loading ? "Redirecting to Stripe..." : trial ? `Start ${TRIAL_DAYS}-day free trial` : `Upgrade for ${planPrice(plan)}${PREMIUM_PLANS[plan].per}`}
              </button>
              {needTick && !startNow && (
                <p role="alert" className="mt-2 text-center text-xs font-semibold text-gold-bright">
                  Tick the box above first: it confirms you want Premium to start now (German law asks for it).
                </p>
              )}
              {trial && (
                <p className="mt-2 text-center text-xs text-muted">
                  €0 today. Then {planPrice(plan)}{PREMIUM_PLANS[plan].per}. We email you 3 days before.
                </p>
              )}
              {trial && friend && (
                <p className="mt-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-center text-xs text-gold-bright">
                  Friend invite: {friend.percent}% off your first {friend.months} months after the trial. Applied at checkout.
                </p>
              )}
              </>
            )}
          </div>
        )}
        {error && (
          <div
            className={`mt-4 rounded-md p-3 text-center text-sm ${
              notConfigured ? "bg-surface-raised text-muted" : "bg-red-50 text-red-700 border border-red-200"
            }`}
          >
            {error}
          </div>
        )}
        </aside>
      </div>
      <PremiumFaq />
    </>
  );
}

// Short answers to what people ask before paying. Each opens on tap, no JavaScript needed.
function PremiumFaq() {
  const qa: [string, ReactNode][] = [
    [
      "Is there a free trial?",
      <>First-time members get {TRIAL_DAYS} days free. Stripe takes your card at checkout but charges nothing until the trial ends, and we email you 3 days before. Cancel before then and you pay nothing.</>,
    ],
    [
      "Is there a refer-a-friend deal?",
      <>Yes. Share your invite link from your <Link href="/account#invite" className="underline hover:text-gold-bright">account page</Link>. Friends who sign up with it get 50% off their first 3 months of Premium after the free trial, and once they pay for the first time you get a free month (up to 12).</>,
    ],
    [
      "How do I cancel?",
      <>Any time, on the <Link href="/cancel" className="underline hover:text-gold-bright">cancel page</Link>. You keep Premium until the end of the month or year you paid for, and you aren&apos;t charged again.</>,
    ],
    [
      "What happens to my decks if I stop Premium?",
      <>They all stay. Free accounts can keep up to {FREE_TIER_DECK_LIMIT} decks, so you can still open and edit everything; you just can&apos;t add new decks while you&apos;re over that number.</>,
    ],
    [
      "How do I pay, and is VAT added?",
      <>Payment goes through Stripe (cards and the other methods Stripe offers at checkout). Prices are in euros and are final. {PREMIUM_VAT_NOTE}</>,
    ],
    [
      "Can I switch between monthly and yearly?",
      <>Yes. Cancel your current plan, and when it runs out choose the other one. Your decks and settings stay as they are.</>,
    ],
  ];
  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      <h2 className="mb-4 font-display text-2xl font-semibold text-foreground">Questions</h2>
      <div className="divide-y divide-border rounded-xl border border-border bg-surface">
        {qa.map(([q, a]) => (
          <details key={q} className="group px-4 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-foreground">
              {q}
              <span aria-hidden className="text-gold transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
