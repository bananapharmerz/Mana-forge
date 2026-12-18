// Runs pa11y (WCAG 2 AA) on the pages that matter most and saves what it finds as the baseline.
// Re-run by hand before big releases and compare with a11y/pa11y-baseline.json:
//   node a11y/baseline.mjs [site]        (default https://manaforgehub.com)
// pa11y downloads its own Chrome unless you point it at yours:
//   PUPPETEER_SKIP_DOWNLOAD=1 PA11Y_CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const site = (process.argv[2] || "https://manaforgehub.com").replace(/\/+$/, "");
const PAGES = ["/", "/commanders", "/prices", "/premium"];

const config = { standard: "WCAG2AA", timeout: 60000, ...(process.env.PA11Y_CHROME ? { chromeLaunchConfig: { executablePath: process.env.PA11Y_CHROME } } : {}) };
const cfgFile = path.join(mkdtempSync(path.join(tmpdir(), "pa11y-")), "config.json");
writeFileSync(cfgFile, JSON.stringify(config));

const pages = {};
for (const p of PAGES) {
  let out;
  try {
    out = execFileSync("npx", ["-y", "pa11y@9", "--config", cfgFile, "--reporter", "json", site + p], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell: process.platform === "win32" });
  } catch (e) {
    out = e.stdout; // pa11y exits with 2 when it finds issues
  }
  pages[p] = JSON.parse(out).map((i) => ({ code: i.code, selector: i.selector, message: i.message }));
  console.log(`${p}: ${pages[p].length} issue${pages[p].length === 1 ? "" : "s"}`);
}

const file = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "pa11y-baseline.json");
writeFileSync(file, JSON.stringify({ checkedAt: new Date().toISOString(), site, standard: "WCAG2AA", theme: "dark (the default)", pages }, null, 2) + "\n");
console.log(`Saved ${file}`);
