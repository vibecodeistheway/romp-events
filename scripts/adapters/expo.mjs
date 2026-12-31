// Singapore EXPO's event listing. Its WordPress API leaves out the dates, so
// this reads the cards on the listing page instead. Most EXPO events are
// trade shows and concerts; the keyword filter keeps baby fairs and family
// carnivals.

import { getText, looksKiddish, stripHtml } from "../lib.mjs";

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");

// "16 – 25 Oct 2026", "31 Oct – 1 Nov 2026", "25 Oct 2026",
// "30 Oct – 1 Nov 2026 & 6 – 9 Nov 2026" → [[startYmd, endYmd], …]
export function parseRanges(text) {
  const ranges = [];
  for (const part of text.split("&")) {
    const m = part.trim().match(/^(\d{1,2})(?:\s+([A-Za-z]{3})[a-z]*)?(?:\s+(\d{4}))?(?:\s*[–-]\s*(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4}))?$/);
    if (!m) continue;
    const [, d1, m1, y1, d2, m2, y2] = m;
    const endM = MONTHS[(m2 || m1 || "").toLowerCase()], endY = Number(y2 || y1);
    if (!endM || !endY) continue;
    const startM = m1 ? MONTHS[m1.toLowerCase()] : endM, startY = y1 ? Number(y1) : endY;
    const start = `${startY}-${pad(startM)}-${pad(d1)}`;
    const end = d2 ? `${endY}-${pad(endM)}-${pad(d2)}` : start;
    ranges.push([start, end]);
  }
  return ranges;
}

export default async function expo({ today, horizon }, source) {
  const html = await getText(source.url);
  const events = [];
  for (const [, block] of html.matchAll(/<div class="expo-event remove-wrap">([\s\S]*?)LEARN MORE/g)) {
    const title = stripHtml(block.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]);
    const url = block.match(/href="([^"]+events-at-expo[^"]+)"/)?.[1] ?? source.url;
    const [when = "", hall = ""] = [...block.matchAll(/expo-icon-label">([\s\S]*?)<\/div>/g)].map((m) => stripHtml(m[1]));
    if (!title || !looksKiddish(title)) continue;
    for (const [start, end] of parseRanges(when)) {
      if (end < today || start > horizon) continue;
      events.push({
        id: `expo-${url}-${start}`,
        title,
        start: start + "T00:00:00",
        end: end + "T23:59:00",
        allDay: true,
        venue: `Singapore EXPO${hall ? ", " + hall : ""}`,
        organiser: "Singapore EXPO",
        address: "1 Expo Drive, Singapore 486150",
        lat: 1.3349,
        lng: 103.9617,
        priceMin: null,
        priceMax: null,
        audience: [],
        summary: "",
        url,
        image: block.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null,
      });
    }
  }
  return events;
}
