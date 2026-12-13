"use client";

import PasswordInput from "@/components/PasswordInput";
import { useState, useSyncExternalStore } from "react";
import Turnstile from "@/components/Turnstile";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { confirmAgeForGoogle, signup } from "@/app/actions/auth";
import GoogleButton from "@/components/GoogleButton";
import { importGuestDeck } from "@/app/actions/decks";
import { clearGuestDeck, loadGuestDeck } from "@/lib/guestDeck";
import { trackGoal } from "@/components/SiteTracker";
import { USERNAME_MAX } from "@/lib/username";
import { TRIAL_DAYS } from "@/lib/tier";

const noSubscribe = () => () => {};

export default function SignupPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ofAge, setOfAge] = useState(false);
  const [weekly, setWeekly] = useState(false); // the weekly roundup: unticked unless they tick it
  const [error, setError] = useState<string | null>(null);
  const [human, setHuman] = useState("");
  const [humanReset, setHumanReset] = useState(0);
  const [loading, setLoading] = useState(false);
  // Came through a friend's invite link (/r/<code> sends people here with ?invited=1)
  const invited = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).has("invited"),
    () => false
  );
  // Sent back here by Google sign-in for a new account: they still need to confirm they're 16+.
  const fromGoogle = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("google") === "1",
    () => false
  );
  // Picked a plan on /premium while signed out: an account is a step they didn't expect, so we
  // say it's step 1 of 2 and that the plan comes right after, instead of a plain "Create account".
  const forPremium = useSyncExternalStore(
    noSubscribe,
    () => (new URLSearchParams(window.location.search).get("callbackUrl") || "").startsWith("/premium"),
    () => false
  );
  const nextPage = () => {
    const wanted = new URLSearchParams(window.location.search).get("callbackUrl") || "";
    return wanted.startsWith("/") && !wanted.startsWith("//") && !wanted.startsWith("/\\") ? wanted : "/deck-builder";
  };
  async function beforeGoogle() {
    const r = await confirmAgeForGoogle(ofAge).catch(() => ({ ok: false, error: "Something went wrong. Try again." }));
    if (!r.ok) setError(r.error ?? "Tick \u201cI'm 16 or older\u201d first.");
    return r.ok;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signup(email, password, "", ofAge, human, weekly, username);
    if (!result.ok) {
      setHumanReset((n) => n + 1); // a Turnstile token works once
      setError(result.error);
      setLoading(false);
      return;
    }

    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);

    if (res?.error) {
      // Covers a rare sign-in glitch and the "this email already has an account" case, without
      // revealing which — the account owner is emailed separately.
      setError("Almost there — check your email to finish. If you already have an account with this email, please sign in instead.");
      return;
    }
    trackGoal("signup");
    // A deck they built as a guest moves into the new account and opens straight away.
    const draft = loadGuestDeck();
    if (draft) {
      const r = await importGuestDeck(draft).catch(() => null);
      if (r?.ok) {
        trackGoal("deck");
        clearGuestDeck();
        router.push(`/deck-builder/${r.id}`);
        router.refresh();
        return;
      }
    }
    // Back to where they came from (e.g. the Premium page), but only ever a page on this site.
    const wanted = new URLSearchParams(window.location.search).get("callbackUrl") || "";
    const next = wanted.startsWith("/") && !wanted.startsWith("//") && !wanted.startsWith("/\\") ? wanted : "/deck-builder";
    router.push(next);
    router.refresh();
  }

  return (
    <div className="forge-band relative flex min-h-[calc(100vh-9rem)] items-start justify-center px-4 py-14 sm:items-center">
      <div className="relative w-full max-w-sm rounded-2xl border border-[#3a2f1c] bg-surface px-6 py-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] sm:px-8">
      <Link href="/" className="mb-5 inline-flex items-center gap-1 text-xs font-semibold text-gold-bright hover:underline">
        ← Browse Mana Forge free
      </Link>
      {invited && (
        <p className="mb-4 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-foreground">
          🎁 A friend invited you: you get <b>50% off Premium for your first 3 months</b> (after the free trial) whenever you want it.
        </p>
      )}
      {fromGoogle && (
        <p className="mb-4 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-foreground">
          Almost there: tick <b>I&apos;m 16 or older</b> below, then tap <b>Continue with Google</b> again to create your account.
        </p>
      )}
      {forPremium ? (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-bright">Step 1 of 2</p>
          <h1 className="font-display text-3xl font-semibold text-foreground">Your free account</h1>
          <p className="mt-1 text-sm text-muted">
            Premium needs an account to live on. Step 2: pick your plan. First-time members get {TRIAL_DAYS} days free.
          </p>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-semibold text-foreground">Create account</h1>
          <p className="mt-1 text-sm text-muted">
            Free accounts save up to 10 decks and can play online. Premium adds unlimited decks, no ads and price alerts.
          </p>
        </>
      )}
      {/* One tap with Google comes first; the age box sits above it because both ways need it. */}
      <label className="mt-6 flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          required
          form="signup-form"
          checked={ofAge}
          onChange={(e) => setOfAge(e.target.checked)}
          className="mt-1 accent-[var(--color-gold)]"
        />
        <span>I&apos;m 16 or older.</span>
      </label>
      <div className="mt-4">
        <GoogleButton callbackUrl={nextPage} before={beforeGoogle} first />
      </div>
      <form id="signup-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="signup-username" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
            Username
          </label>
          <div className="flex items-stretch overflow-hidden rounded-md border border-border bg-surface focus-within:border-gold">
            <span className="flex select-none items-center pl-3 pr-1 text-sm text-muted">/u/</span>
            <input
              id="signup-username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={USERNAME_MAX}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="yourname"
              className="w-full bg-transparent py-2 pr-3 text-sm text-foreground focus:outline-none"
            />
          </div>
          <p className="mt-1 text-xs text-muted">Your public handle. Letters, numbers and underscores, 3–{USERNAME_MAX} characters.</p>
        </div>
        <div>
          <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-gold focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="signup-password" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
            Password
          </label>
          <PasswordInput
            id="signup-password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-gold focus:outline-none"
          />
          <p className="mt-1 text-xs text-muted">At least 8 characters, with a letter and a number. Passwords found in data breaches are refused.</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="mt-1 accent-[var(--color-gold)]" />
          <span>
            Send me the weekly roundup (Mondays: price movers, commander of the week, challenges). Optional; starts once you confirm your email, unsubscribe in one
            click.
          </span>
        </label>
        <Turnstile onToken={setHuman} resetKey={humanReset} />
        {error && <p className="text-sm text-down">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="mt-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black hover:bg-gold-bright disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>
        <p className="text-xs text-muted">
          By creating an account you agree to the{" "}
          <Link href="/legal/terms" className="underline hover:text-gold-bright">Terms</Link> and{" "}
          <Link href="/legal/privacy" className="underline hover:text-gold-bright">Privacy policy</Link>.
        </p>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-gold-bright underline">
          Sign in
        </Link>
      </p>
      </div>
    </div>
  );
}
