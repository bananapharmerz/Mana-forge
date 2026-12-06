"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { reportClientError } from "@/lib/reportClientError";

// Sends anonymous page statistics to /api/a: which page, where the visitor came from, how long they
// stayed, how far they scrolled and what they clicked. No cookies, no browser storage, no IDs.
// Visitors with Do Not Track or Global Privacy Control switched on aren't counted at all.

function send(data: Record<string, unknown>) {
  try {
    const body = JSON.stringify(data);
    if (navigator.sendBeacon) navigator.sendBeacon("/api/a", new Blob([body], { type: "text/plain" }));
    else void fetch("/api/a", { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } });
  } catch {
    /* never mind */
  }
}

const optedOut = () =>
  typeof navigator !== "undefined" && (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true);

/**
 * A milestone in the visitor's journey ("signup", "deck", "premium"), sent as an anonymous click
 * named "goal: <name>". It carries nothing new (same daily visitor code, no account id), so Nexus
 * can tell which landing pages and sources lead to sign-ups and decks without linking to anyone.
 */
export function trackGoal(name: "signup" | "deck" | "premium") {
  if (typeof window === "undefined" || optedOut()) return;
  send({ k: "click", p: window.location.pathname, t: `goal: ${name}` });
}

export default function SiteTracker() {
  const pathname = usePathname();
  const page = useRef<{ path: string; start: number; scroll: number; sent: boolean } | null>(null);

  useEffect(() => {
    if (optedOut()) return;
    const leave = () => {
      const p = page.current;
      if (!p || p.sent) return;
      p.sent = true;
      send({ k: "leave", p: p.path, ms: Date.now() - p.start, sc: p.scroll });
    };
    const onScroll = () => {
      const p = page.current;
      if (!p) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.round((window.scrollY / max) * 100) : 100;
      if (pct > p.scroll) p.scroll = Math.min(100, pct);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    // Rage clicks: three clicks within a second on the same spot means something didn't respond
    // the way the visitor expected. Reported once per spot per page view.
    let recent: { x: number; y: number; t: number }[] = [];
    const raged = new Set<string>();
    const onAnyClick = (e: MouseEvent) => {
      const now = e.timeStamp;
      recent = recent.filter((c) => now - c.t < 1000 && Math.abs(c.x - e.clientX) < 30 && Math.abs(c.y - e.clientY) < 30);
      recent.push({ x: e.clientX, y: e.clientY, t: now });
      if (recent.length < 3 || !page.current) return;
      const target = e.target as HTMLElement | null;
      const el = (target?.closest?.("a, button, [data-track], img, h1, h2, h3, label, li, td, p, div") as HTMLElement | null) ?? target;
      const label = (el?.dataset?.track || el?.getAttribute?.("aria-label") || el?.getAttribute?.("alt") || el?.textContent || el?.tagName || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 50);
      const key = `${page.current.path}|${label}`;
      if (!label || raged.has(key)) return;
      raged.add(key);
      recent = [];
      send({ k: "click", p: page.current.path, t: `rage: ${label}` });
    };
    const onClick = (e: MouseEvent) => {
      onAnyClick(e);
      const el = (e.target as Element | null)?.closest?.("a, button, [data-track]") as HTMLElement | null;
      if (!el || !page.current) return;
      let t = el.dataset.track ?? "";
      if (!t && el instanceof HTMLAnchorElement) {
        try {
          const u = new URL(el.href, location.href);
          t = u.host === location.host ? `→ ${u.pathname}` : `↗ ${u.host}`;
        } catch {
          t = "";
        }
      }
      if (!t) t = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
      if (t) send({ k: "click", p: page.current.path, t });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", leave);
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (optedOut() || !pathname) return;
    // Leaving the previous page inside the site counts as a "leave" for that page too.
    const prev = page.current;
    if (prev && !prev.sent) send({ k: "leave", p: prev.path, ms: Date.now() - prev.start, sc: prev.scroll });
    page.current = { path: pathname, start: Date.now(), scroll: 0, sent: false };
    const params = new URLSearchParams(location.search);
    send({ k: "view", p: pathname, r: prev ? "" : document.referrer, s: params.get("utm_source") ?? params.get("ref") ?? "" });
  }, [pathname]);

  // Error pages only see render crashes. A broken click handler, a failed deck save or a play-room
  // socket callback never reaches them, so catch those here and send them the same masked way.
  // At most 3 per page view, one per message, and only errors from our own scripts: extension
  // noise and the browser's own warnings would just bury the real ones in the Repair Yard.
  useEffect(() => {
    const MAX_PER_PAGE = 3;
    let path = window.location.pathname;
    let count = 0;
    const seen = new Set<string>();
    const report = (err: unknown) => {
      try {
        if (window.location.pathname !== path) {
          path = window.location.pathname;
          count = 0;
          seen.clear();
        }
        const error = err instanceof Error ? err : new Error(typeof err === "string" ? err : "Unhandled promise rejection");
        const message = String(error.message || error.name || "");
        if (!message || message === "Script error." || /ResizeObserver loop/i.test(message)) return;
        if (count >= MAX_PER_PAGE || seen.has(message)) return;
        seen.add(message);
        count++;
        reportClientError(error);
      } catch {
        // Reporting an error must never cause another one.
      }
    };
    const onError = (e: ErrorEvent) => {
      try {
        // No filename or someone else's (an extension, an ad script): not ours to fix.
        if (!e.filename || new URL(e.filename, location.href).origin !== location.origin) return;
        report(e.error ?? e.message);
      } catch {
        /* never mind */
      }
    };
    const onRejection = (e: PromiseRejectionEvent) => report(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // When the tab comes back after being hidden, start a fresh "visit" of this page.
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible" && page.current?.sent) page.current = { path: page.current.path, start: Date.now(), scroll: page.current.scroll, sent: false };
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);

  return null;
}
