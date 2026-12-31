// onePA (People's Association): community centre and residents' network events.
//
// onePA's own events page loads results from this search endpoint. It needs
// no key. Search is keyword-only with no "for kids" facet, so we fan out over
// family keywords, merge, then filter on the event's own text.

import { looksKiddish, sleep } from "../lib.mjs";

const KEYWORDS = [
  "kids", "children", "child", "family", "families", "carnival", "fun day",
  "parent", "toddler", "preschool", "children's day", "halloween", "christmas",
  "new year", "picnic", "storytelling", "playground", "funfair", "family day", "bouncy",
];

// Excludes term-long classes and clubs, which onePA also lists as "events".
const MAX_DAYS = 3;
const SKIP_CATEGORIES = new Set(["Active Ageing", "Overseas Outings & Tours", "Kopi Talks & Dialogues"]);

async function search(keyword, today) {
  const out = [];
  for (let skip = 0; skip < 300; skip += 100) {
    const res = await fetch("https://www.onepa.gov.sg/-api/search/query", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (kids-events updater)" },
      body: JSON.stringify({
        searchKeyword: keyword,
        pagination: { skip, take: 100 },
        filter: {
          type: "and",
          filters: [
            { name: "type", type: "eq", value: "Event" },
            { name: "ticket_end_date", type: "gte", value: today },
          ],
        },
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`onePA ${res.status} for "${keyword}"`);
    const widget = (await res.json()).widgets?.[0];
    const items = widget?.content ?? [];
    out.push(...items);
    if (items.length < 100 || out.length >= (widget?.total_item ?? 0)) break;
    await sleep(200);
  }
  return out;
}

// onePA stamps Singapore time with a "+00:00" offset (an 8am class comes back
// as 08:00+00:00), so drop the offset rather than converting.
const wallClock = (iso) => (iso ? iso.slice(0, 19) : null);

// The event page is found by the product code at the end; the words are for people.
export function pageUrl(e) {
  if (!e.product_code) return null;
  const words = e.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `https://www.onepa.gov.sg/events/${words ? words + "-" : ""}${e.product_code}`;
}

export default async function onepa({ today, horizon }) {
  const raw = new Map();
  for (const k of KEYWORDS) {
    for (const e of await search(k, today)) raw.set(e.id, e);
    await sleep(150);
  }

  const seen = new Set();
  const events = [];
  for (const e of raw.values()) {
    const xp = e.xp ?? {};
    const start = wallClock(e.start_date), end = wallClock(e.end_date);
    if (!start || !e.name || xp.Cancelled || xp.Archived || xp.Published === false) continue;
    const day = start.slice(0, 10);
    if (day < today || day > horizon) continue;
    if ((Date.parse(end) - Date.parse(start)) / 86400e3 > MAX_DAYS) continue;
    if (SKIP_CATEGORIES.has(e.categories_level_1?.[0])) continue;
    const summary = (xp.SummaryBox || "").replace(/\s+/g, " ").trim();
    if (!looksKiddish(e.name, summary)) continue;

    // The same event is often listed once per ticket batch ("… - Hansa
    // Registration", "… - SM40 Registration"); keep one.
    const key = e.name.replace(/\s*-\s*[^-]*registration.*$/i, "").toLowerCase() + "|" + day;
    if (seen.has(key)) continue;
    seen.add(key);

    const lat = Number(xp.MapLat), lng = Number(xp.MapLng);
    events.push({
      id: e.id,
      title: e.name.trim(),
      start,
      end,
      allDay: false,
      venue: xp.Venue?.trim() || e.outlet_name,
      organiser: e.outlet_name,
      address: xp.Address?.trim() || null,
      lat: lat || null,
      lng: lng || null,
      priceMin: e.min_price ?? null,
      priceMax: e.max_price ?? null,
      audience: [],
      summary: summary.slice(0, 280),
      url: pageUrl(e),
      image: null,
    });
  }
  return events;
}
