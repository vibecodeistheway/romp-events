// Turns a collected event into the entry format the website reads.
import { addDays, MAX_DAYS, durationDays } from "./lib.mjs";

export const AHEAD_DAYS = 42;

// Residents-only, passengers-only, or not a family outing.
const LEAVE_OUT = /\bcondo|clubhouse|\bEC\b|massage|\btransit\b/i;
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hhmm = (t) => t.slice(11, 16);

export function category(e) {
  const t = e.title;
  if (/workshop|coding|robotics|craft|class\b|making/i.test(t)) return "workshop";
  if (/show|concert|puppet|theatre|movie/i.test(t)) return "show";
  if (/sport|dance|bike|brisk walk|\brun\b|swim/i.test(t)) return "sports";
  if (/festival|\bfair\b|festive/i.test(t)) return "festival";
  if (e.source === "onepa") return "community";
  if (/park|garden|nature|outdoor/i.test(t)) return "outdoor";
  return "other";
}

export function price(e) {
  if (e.priceMin == null) return { price: "Check price on the event page", free: false };
  if (!e.priceMin && !e.priceMax) return { price: "Free", free: true };
  const a = `$${+e.priceMin}`, b = `$${+(e.priceMax ?? e.priceMin)}`;
  return { price: a === b ? a : `${a}–${b}`, free: false };
}

// Changi gives the terminal in the address, so say it: "T3 Public, Level 2 …".
const venueOf = (e) => e.source === "changi"
  ? (e.address ? `Changi Airport, ${e.address.replace(/\s*\b\d{6}$/, "")}` : "Changi Airport & Jewel (see the event page)")
  : (e.venue || e.sourceName).trim();

/** An entry, or a string saying why it was left out. */
export function toEntry(e, place, today) {
  if (LEAVE_OUT.test(`${e.title} ${e.venue} ${e.address ?? ""}`)) return "not open to every family";
  if (!e.url?.startsWith("https://")) return "no page of its own";
  if (!place) return "couldn't place it on the map";
  const first = e.start.slice(0, 10), last = (e.end ?? e.start).slice(0, 10);
  if (durationDays(e) > MAX_DAYS) return "permanent, not an event";
  const limit = addDays(today, AHEAD_DAYS);
  const dates = [];
  for (let d = first < today ? today : first; d <= last && d <= limit; d = addDays(d, 1)) dates.push(d);
  if (!dates.length) return "outside the next six weeks";

  // 00:00–23:59 means "hours not given"; the website shows it as such.
  let time = e.allDay ? ["00:00", "23:59"] : [hhmm(e.start), hhmm(e.end ?? e.start)];
  if (!e.allDay && time[1] <= time[0]) time = ["00:00", "23:59"];
  return {
    id: slug(`${e.source}-${e.source === "onepa" ? e.id.replace(/\D/g, "") : `${e.title.slice(0, 36)}-${first}`}`).slice(0, 60),
    title: e.title.replace(/\s+/g, " ").trim(),
    organiser: e.organiser || e.sourceName,
    url: e.url,
    venue: venueOf(e),
    lat: place.lat, lon: place.lon,
    category: category(e),
    dates, time,
    ...price(e),
    ...(e.source === "onepa" ? { booking: "Check onePA for tickets and places left" } : {}),
    ...(e.summary ? { summary: e.summary } : {}),
    ...(e.image?.startsWith("https://") ? { image: e.image } : {}),
    checked: today,
  };
}
