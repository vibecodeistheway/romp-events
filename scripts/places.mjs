// Finds map coordinates for venues whose source gives none.
// Answers are saved in data/places.json, so each place is looked up once.
// Lookups use OpenStreetMap's Nominatim: at most one request a second.
import { sleep } from "./lib.mjs";

export const inSingapore = (lat, lon) => lat >= 1.15 && lat <= 1.49 && lon >= 103.6 && lon <= 104.1;

const CHANGI = [
  [/\bT1\b|terminal 1/i, 1.3614, 103.9902], [/\bT2\b|terminal 2/i, 1.3574, 103.9888],
  [/\bT3\b|terminal 3/i, 1.3563, 103.9865], [/\bT4\b|terminal 4/i, 1.3386, 103.9836], [/jewel/i, 1.3602, 103.9898],
];

export function changiPlace(text) {
  const hit = CHANGI.find(([re]) => re.test(text));
  // No terminal given: the middle of the airport.
  return hit ? { lat: hit[1], lon: hit[2] } : { lat: 1.3592, lon: 103.9888 };
}

// The most exact description first, then the building it belongs to.
export function queriesFor(e) {
  const text = `${e.address ?? ""} ${e.venue ?? ""}`;
  const out = [];
  const block = text.match(/\b(?:blk|block)?\s*(\d{1,4}[A-Z]?)(?:\/\d+[A-Z]?)?\s*,?\s+([A-Z][A-Za-z' ]+?\s(?:road|rd|street|st|avenue|ave|drive|dr|lane|way|close|crescent|plains|walk|link)\b(?:\s\d+)?)/i);
  if (block) out.push(`${block[1]} ${block[2].trim()}`);
  // Only the venue counts: organisers often hold events somewhere else.
  const club = (e.venue ?? "").match(/([A-Za-z][A-Za-z' ]*?)\s+(?:CC\b|Community (?:Club|Centre))/i);
  if (club) out.push(`${club[1].trim()} Community Club`, `${club[1].trim()} Community Centre`);
  const name = (e.venue ?? "").split(/,|\(| - |#/)[0].trim();
  // A name like "Open space" or "Void deck" would match somewhere random.
  if (/park|plaza|hub|mall|museum|garden|square|centre|stadium/i.test(name)) out.push(name);
  return [...new Set(out)];
}

export async function locate(e, cache) {
  if (e.lat && e.lng && inSingapore(e.lat, e.lng)) return { lat: e.lat, lon: e.lng };
  if (e.source === "changi") return changiPlace(`${e.address ?? ""} ${e.title}`);
  for (const q of queriesFor(e)) {
    const key = q.toLowerCase();
    if (!(key in cache)) {
      await sleep(1100);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, countrycodes: "sg", format: "json", limit: "1" })}`,
        { headers: { "User-Agent": "sg-family-events-check/1.0" }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) return null; // busy: try again next run, don't remember a miss
      const [hit] = await res.json();
      cache[key] = hit ? { lat: +Number(hit.lat).toFixed(5), lon: +Number(hit.lon).toFixed(5) } : null;
    }
    const p = cache[key];
    if (p && inSingapore(p.lat, p.lon)) return p;
  }
  return null;
}
