// Adds or updates hand-picked events, after someone has read each one on the
// organiser's own page.
//
//   node scripts/add.mjs new.json
//
// new.json is a list. Each event needs id, title, organiser, url (the
// organiser's or official ticket page), venue, lat, lon, category, and either
// "dates" or "from" + "to" (with optional "days": [0-6], 0 = Sunday).
// Leave out "time" if no hours are given. An event already in the list only
// needs its id and whatever changed: naming it says it was confirmed today.
// To take one out: { "id": "…", "remove": true }.
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sgToday, addDays } from "./lib.mjs";

// Guides are for finding events. The link must go to the source.
export const GUIDES = /sassymama|honeykids|littledayout|bykido|timeout\.|thesmartlocal|thehoneycombers|littlestepsasia|theasianparent|thenewageparents|mothership|klook|facebook\.com|instagram\.com/i;

export function expand(e) {
  const { from, to, days, ...rest } = e;
  if (!from) return rest;
  const dates = [];
  for (let d = from; d <= (to ?? from) && dates.length < 92; d = addDays(d, 1))
    if (!days || days.includes(new Date(d + "T00:00:00Z").getUTCDay())) dates.push(d);
  return { ...rest, dates };
}

async function main() {
  const file = new URL("../data/handpicked.json", import.meta.url);
  const today = sgToday();
  const byId = new Map(JSON.parse(await readFile(file, "utf8")).map((e) => [e.id, e]));
  for (const raw of JSON.parse(await readFile(process.argv[2], "utf8"))) {
    if (raw.remove) { console.log(`${byId.delete(raw.id) ? "removed" : "not in the list"}: ${raw.id}`); continue; }
    const e = { time: ["00:00", "23:59"], ...byId.get(raw.id), ...expand(raw), checked: today };
    if (GUIDES.test(e.url)) throw new Error(`${e.id}: link to the organiser, not ${e.url}`);
    console.log(`${byId.has(e.id) ? "updated" : "added"}: ${e.id}`);
    byId.set(e.id, e);
  }
  const events = [...byId.values()].filter((e) => !e.dates || e.dates.some((d) => d >= today));
  const tmp = join(tmpdir(), `handpicked-${process.pid}.json`);
  await writeFile(tmp, JSON.stringify({ checked: today, events }));
  execFileSync(process.execPath, [new URL("validate.mjs", import.meta.url).pathname.replaceAll("%20", " "), tmp], { stdio: "inherit" });
  await writeFile(file, JSON.stringify(events, null, 2) + "\n");
}
if (process.argv[1]?.endsWith("add.mjs")) await main();
