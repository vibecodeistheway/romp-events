// Ticketing sites run on Fever's white-label platform, such as Defence
// Collective Singapore (Singapore Discovery Centre, Navy Museum, Air Force
// Museum).
//
// The listing page links to each "plan". Each plan page embeds its details
// and bookable dates in an Angular `ng-state` JSON block, but only the first
// bookable date, so a laser-tag session open every day looks the same as a
// one-off festival. Most plans are those permanent attractions, so a plan is
// kept only if its name says it's an event (festival, fair, camp…) and its
// dates fall within a short span.
//
// Options (from sheet-sources.json):
//   url      the listing page, e.g. https://tickets.defencecollectivesg.com/en/discovery-centre
//   maxSpan  longest span of bookable dates to count as an event (default 7 days)

import { getText, short, sleep, isoToSg } from "../lib.mjs";

const EVENTISH = /festival|fair|carnival|celebration|camp|workshop|holiday|open house|fiesta|family day|children's day|national day/i;

function ngState(html) {
  const m = html.match(/<script id="ng-state" type="application\/json">([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : {};
}

export default async function fever({ today, horizon }, source) {
  const base = new URL(source.url);
  const listing = await getText(source.url);
  const prefix = base.pathname.replace(/\/$/, "");
  const links = [...new Set([...listing.matchAll(new RegExp(`href="(${prefix}/[a-z0-9-]+-\\d+)"`, "g"))].map((m) => m[1]))];
  const maxSpan = source.maxSpan ?? 7;

  const events = [];
  for (const path of links) {
    await sleep(400);
    const url = new URL(path, base).href;
    const state = ngState(await getText(url));
    const plan = Object.entries(state).find(([k]) => k.startsWith("PLAN_DETAIL"))?.[1];
    const sessions = Object.entries(state).find(([k]) => k.startsWith("LEVEL_TICKET_SELECTOR_SESSIONS"))?.[1];
    if (!plan?.name && !plan?.title) continue;
    if (!EVENTISH.test(plan.name || plan.title)) continue;

    // The booking widget lists one item per bookable date.
    const dates = (sessions?.level?.items ?? []).map((i) => i.default_label).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const session = plan.defaultSession;
    if (!dates.length && !session) continue;
    const first = dates[0] ?? isoToSg(session.startsAtIso).slice(0, 10);
    const last = dates.at(-1) ?? isoToSg(session.endsAtIso).slice(0, 10);
    const span = (Date.parse(last) - Date.parse(first)) / 86400e3;
    if (span > maxSpan) continue;
    if (last < today || first > horizon) continue;

    // Opening hours live only in the description ("Time: 10AM - 6PM").
    const desc = plan.description ?? "";
    const hours = desc.match(/Time:\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
    const to24 = (h, m, ap) => `${String((Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0)).padStart(2, "0")}:${m || "00"}:00`;
    const place = plan.defaultPlace ?? {};
    const prices = [...(sessions?.level?.items ?? [])].flatMap((d) => d.level?.items ?? []).map((s) => s.value?.price).filter((p) => typeof p === "number");
    const minPrice = prices.length ? Math.min(...prices) : session?.price ?? null;

    events.push({
      id: `${source.id}-${plan.id ?? path}`,
      // Plan names end in " - Tickets".
      title: (plan.name || plan.title).replace(/\s*-\s*Tickets$/i, "").trim(),
      start: `${first}T${hours ? to24(hours[1], hours[2], hours[3]) : "00:00:00"}`,
      end: `${last}T${hours ? to24(hours[4], hours[5], hours[6]) : "23:59:00"}`,
      allDay: !hours,
      venue: place.name || source.name,
      organiser: source.name,
      address: place.address || null,
      lat: place.latitude || null,
      lng: place.longitude || null,
      // Free registration shows up as a $0 ticket alongside paid passes.
      priceMin: minPrice,
      priceMax: prices.length ? Math.max(...prices) : minPrice,
      audience: [],
      summary: short(desc),
      url,
      image: plan.coverImage || null,
    });
  }
  return events;
}
