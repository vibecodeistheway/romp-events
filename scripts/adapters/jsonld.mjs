// Any page that describes its events with schema.org Event markup
// (<script type="application/ld+json">). Changi Airport and Babyland do.
//
// Options (from sources.json):
//   url       the page to read
//   kidsOnly  true if every event on the page is for families (Babyland);
//             otherwise events must pass the keyword filter (Changi).

import { getText, isoToSg, looksKiddish, short } from "../lib.mjs";

function collectEvents(node, out) {
  if (Array.isArray(node)) return node.forEach((n) => collectEvents(n, out));
  if (!node || typeof node !== "object") return;
  const type = [].concat(node["@type"] ?? []);
  if (type.some((t) => /Event$/.test(t))) out.push(node);
  for (const v of Object.values(node)) if (v && typeof v === "object") collectEvents(v, out);
}

function placeOf(ev) {
  const locs = [].concat(ev.location ?? []);
  const place = locs.find((l) => l?.["@type"] === "Place") ?? locs[0];
  if (!place) return {};
  const a = place.address;
  const address = typeof a === "string" ? a : [a?.streetAddress, a?.postalCode].filter(Boolean).join(" ");
  return {
    venue: place.name || null,
    address: address || null,
    lat: Number(place.geo?.latitude) || null,
    lng: Number(place.geo?.longitude) || null,
  };
}

export default async function jsonld({ today, horizon }, source) {
  const html = await getText(source.url);
  const found = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { collectEvents(JSON.parse(m[1]), found); } catch { /* malformed block; skip it */ }
  }

  const events = [];
  for (const e of found) {
    const start = isoToSg(e.startDate), end = isoToSg(e.endDate) || start;
    if (!start || !e.name) continue;
    if (end.slice(0, 10) < today || start.slice(0, 10) > horizon) continue;
    const summary = short(e.description);
    if (!source.kidsOnly && !looksKiddish(e.name, summary)) continue;
    const offer = [].concat(e.offers ?? [])[0];
    const price = offer?.price != null ? Number(offer.price) : null;
    const url = e.url || [].concat(e.location ?? []).find((l) => l?.url)?.url || source.url;
    events.push({
      id: `${source.id}-${e["@id"] || url}-${start.slice(0, 10)}`,
      title: short(e.name, 140),
      start,
      end,
      allDay: /^\d{4}-\d{2}-\d{2}$/.test(e.startDate) || start.endsWith("T00:00:00"),
      organiser: source.name,
      ...placeOf(e),
      venue: placeOf(e).venue || source.name,
      priceMin: price,
      priceMax: price,
      audience: [],
      summary,
      url,
      image: typeof e.image === "string" ? e.image : e.image?.url ?? null,
    });
  }
  return events;
}
