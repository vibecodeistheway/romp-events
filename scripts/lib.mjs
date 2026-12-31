// Shared helpers for the event adapters.
//
// Every adapter returns events in one shape:
//   { id, source, title, start, end, allDay, venue, address, lat, lng,
//     priceMin, priceMax, audience, summary, url, image }
// `start` and `end` are Singapore wall-clock strings, "YYYY-MM-DDTHH:MM:SS".

export const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

export const WINDOW_DAYS = 60;

// Longer than this and it's an exhibition or campaign rather than a day out.
// Those are still kept but shown as "ongoing" instead of on every calendar day.
export const ONGOING_DAYS = 7;

// Longer than this and it's a permanent fixture ("Live Performances",
// ending 2099); drop it.
export const MAX_DAYS = 180;

export function sgNow() {
  return new Date(Date.now() + 8 * 3600e3);
}
export function sgToday() {
  return sgNow().toISOString().slice(0, 10);
}
export function addDays(ymd, n) {
  return new Date(Date.parse(ymd + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
}

// A real ISO timestamp with an offset → Singapore wall-clock time.
export function isoToSg(iso) {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso + "T00:00:00";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t + 8 * 3600e3).toISOString().slice(0, 19);
}

export function stripHtml(s) {
  return String(s ?? "")
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function short(s, n = 280) {
  s = stripHtml(s);
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

export async function getText(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, "Accept-Language": "en-SG,en;q=0.9", ...init.headers },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  return res.text();
}
export async function getJson(url, init) {
  return JSON.parse(await getText(url, init));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Words that suggest an event is for kids or families. Used by sources that
// don't tag their audience (onePA, malls, EXPO).
export const KIDDISH = /\bkid|child|famil|carnival|fun ?day|funfest|fun fair|funfair|fiesta|parent|toddler|pre-?school|halloween|trick.or.treat|costume|picnic|story|playground|bouncy|little|junior|young|baby|babies|tots?\b|lantern|christmas|santa|magic show|puppet|play ?day|pok[eé]mon|lego|mummy|mummies|maternity|bookfest|school holiday/i;

// Matched a keyword but isn't a kid outing.
export const EXCLUDE = /senior|elderly|active ageing|\bAAC\b|karaoke|mahjong|retiree|caregiv|dementia|booth|vendor|shortlisted|\bCPR\b|\bAED\b|\bCPF\b|suicide|horror|fright|nightmare|dystopian|whisky|whiskey|glenlivet|macallan|prada|silent disco|after dark/i;

export function looksKiddish(...texts) {
  const s = texts.filter(Boolean).join(" ");
  return KIDDISH.test(s) && !EXCLUDE.test(s);
}

export function durationDays(ev) {
  return (Date.parse(ev.end || ev.start) - Date.parse(ev.start)) / 86400e3;
}
