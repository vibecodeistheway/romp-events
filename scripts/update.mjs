// The weekly event check. Reads every source, re-checks the hand-picked
// entries, and writes events.json, which the app's website reads.
//
//   node scripts/update.mjs
//
// Exits 1 without touching events.json if the result looks broken, so GitHub
// emails the owner and the last good list stays up.
import { readFile, writeFile, appendFile } from "node:fs/promises";
import { sgToday, addDays, getText, stripHtml } from "./lib.mjs";
import { AHEAD_DAYS, toEntry } from "./convert.mjs";
import { locate } from "./places.mjs";
import onepa from "./adapters/onepa.mjs";
import jsonld from "./adapters/jsonld.mjs";
import expo from "./adapters/expo.mjs";
import fever from "./adapters/fever.mjs";

const ADAPTERS = { onepa, jsonld, expo, fever };
const MUST_WORK = new Set(["onepa"]);
const KEEP_DAYS = 6; // the app hides anything unchecked for 7 days
const file = (p) => new URL(`../${p}`, import.meta.url);
const read = async (p, fallback) => { try { return JSON.parse(await readFile(file(p), "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; } };
const save = (p, v) => writeFile(file(p), JSON.stringify(v, null, 2) + "\n");

/** Is a hand-picked event's page still up, still about it, and not called off? */
export function pageProblem(html, title) {
  const text = stripHtml(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")).toLowerCase();
  const all = html.toLowerCase();
  // Some sites send GitHub's servers an almost empty "checking your browser"
  // page. That says nothing about the event, so it isn't a reason to drop it.
  if (text.length < 1000) return `page can't be read: the site sent a blocked or empty page (${text.length} letters)`;
  const words = title.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  if (words.length && words.filter((w) => all.includes(w)).length / words.length < 0.6) return `page no longer mentions it (${text.length} letters read)`;
  if (/(event|session|programme|tour|show|exhibition|workshop) (has been|is|was) (cancelled|postponed)/.test(text)) return "page says it is cancelled or postponed";
  return null;
}

async function main() {
  const today = sgToday(), horizon = addDays(today, AHEAD_DAYS);
  const previous = await read("events.json", { events: [] });
  const places = await read("data/places.json", {});
  const lines = [], entries = [], failedMust = [];

  for (const source of await read("data/sources.json", [])) {
    try {
      const found = await ADAPTERS[source.method]({ today, horizon }, source);
      const why = {};
      let used = 0;
      for (const raw of found) {
        const e = { ...raw, source: source.id, sourceName: source.name };
        const entry = toEntry(e, await locate(e, places), today);
        if (typeof entry === "string") why[entry] = (why[entry] ?? 0) + 1;
        else { entries.push(entry); used++; }
      }
      lines.push(`- ✓ ${source.name}: ${used} of ${found.length} used${Object.keys(why).length ? ` (left out: ${Object.entries(why).map(([k, n]) => `${n} ${k}`).join("; ")})` : ""}`);
      if (!found.length && MUST_WORK.has(source.id)) failedMust.push(source.name);
    } catch (err) {
      const kept = previous.events.filter((e) => e.id.startsWith(source.id + "-") && e.dates.at(-1) >= today && e.checked >= addDays(today, -KEEP_DAYS));
      entries.push(...kept);
      lines.push(`- ✗ ${source.name}: ${err.message} (kept ${kept.length} from before)`);
      if (MUST_WORK.has(source.id)) failedMust.push(source.name);
    }
  }

  // Hand-picked entries stay only if their own page can be read again today.
  for (const e of await read("data/handpicked.json", [])) {
    const dates = e.dates.filter((d) => d >= today && d <= horizon);
    if (!dates.length) continue;
    let problem;
    try { problem = pageProblem(await getText(e.url), e.title); } catch (err) { problem = `page can't be read: ${err.message}`; }
    if (!problem) { entries.push({ ...e, dates, checked: today }); continue; }
    // Can't be read from here (a blocked site, or one that needs a browser):
    // keep it while someone confirmed it recently, with the date they did.
    const confirmed = [e.checked, previous.events.find((p) => p.id === e.id)?.checked].filter(Boolean).sort().at(-1);
    const keep = problem.startsWith("page can't") && confirmed >= addDays(today, -KEEP_DAYS);
    if (keep) entries.push({ ...e, dates, checked: confirmed });
    lines.push(`- ? ${e.title}: ${problem} (${keep ? `kept, last confirmed ${confirmed}` : "left out"})`);
  }

  const seen = new Set();
  const events = entries
    .filter((e) => { const k = e.title.toLowerCase() + e.dates[0]; return seen.has(k) || seen.has(e.id) ? false : (seen.add(k), seen.add(e.id)); })
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.title.localeCompare(b.title));
  const before = new Set(previous.events.map((e) => e.id));
  const summary = `Event check ${today}: ${events.length} events, ${events.filter((e) => !before.has(e.id)).length} new`;
  const report = [`## ${summary}`, "", ...lines, ""].join("\n");
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report);

  await save("data/places.json", Object.fromEntries(Object.entries(places).sort()));
  if (failedMust.length || events.length < 5) {
    console.error(`Not publishing: ${failedMust.length ? failedMust.join(", ") + " gave nothing" : "too few events"}`);
    process.exit(1);
  }
  await save("events.json", { checked: today, events });
}

if (process.argv[1] && import.meta.url.endsWith("/scripts/update.mjs") && process.argv[1].endsWith("update.mjs")) await main();
