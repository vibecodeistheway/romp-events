import test from "node:test";
import assert from "node:assert/strict";
import { toEntry } from "../scripts/convert.mjs";
import { pageProblem } from "../scripts/update.mjs";
import { expand, GUIDES } from "../scripts/add.mjs";
import { pageUrl } from "../scripts/adapters/onepa.mjs";
import { changiPlace, queriesFor } from "../scripts/places.mjs";

const at = { lat: 1.3, lon: 103.8 };
const ev = { id: "PA-Event-5", source: "onepa", sourceName: "onePA", title: "Family Carnival", venue: "Some CC", organiser: "Some CC",
  start: "2027-01-09T09:00:00", end: "2027-01-09T12:00:00", allDay: false, priceMin: 0, priceMax: 0, url: "https://www.onepa.gov.sg/events/x-5" };

test("a normal event", () => {
  const e = toEntry(ev, at, "2027-01-04");
  assert.deepEqual([e.id, e.dates, e.time, e.price, e.free, e.checked], ["onepa-5", ["2027-01-09"], ["09:00", "12:00"], "Free", true, "2027-01-04"]);
});
test("a long run is trimmed to today and six weeks", () => {
  const e = toEntry({ ...ev, allDay: true, start: "2026-12-01T00:00:00", end: "2027-04-01T23:59:00" }, at, "2027-01-04");
  assert.equal(e.dates[0], "2027-01-04"); assert.equal(e.dates.at(-1), "2027-02-15");
});
test("what gets left out", () => {
  for (const x of [{ venue: "Clover Condo" }, { url: null }, { start: "2027-06-01T09:00:00", end: "2027-06-01T10:00:00" }])
    assert.equal(typeof toEntry({ ...ev, ...x }, at, "2027-01-04"), "string");
  assert.equal(typeof toEntry(ev, null, "2027-01-04"), "string");
});
test("unknown price is never called free", () => assert.equal(toEntry({ ...ev, priceMin: null, priceMax: null }, at, "2027-01-04").free, false));
test("hand-picked pages", () => {
  const page = "Plan your visit to the centre. ".repeat(50);
  assert.equal(pageProblem("<h1>Friday Stargazing</h1>" + page, "Friday Stargazing"), null);
  assert.match(pageProblem("<h1>Page not found</h1>" + page, "Friday Stargazing"), /no longer/);
  assert.match(pageProblem("<h1>Friday Stargazing</h1>This session is cancelled. " + page, "Friday Stargazing"), /cancelled/);
  assert.match(pageProblem("<h1>Checking your browser</h1>", "Friday Stargazing"), /can't be read/);
});
test("onePA link ends in the product code", () => assert.equal(pageUrl({ name: "Cairnhill CNY Carnival 2027", product_code: "52577698" }), "https://www.onepa.gov.sg/events/cairnhill-cny-carnival-2027-52577698"));
test("vague venues aren't searched for", () => assert.deepEqual(queriesFor({ venue: "Open space", organiser: "Fengshan Pine RN" }), []));
test("an event away from its organiser isn't pinned at the organiser", () => assert.deepEqual(queriesFor({ venue: "DigitallyUS Centre", organiser: "ACE The Place CC" }), ["DigitallyUS Centre"]));
test("a Changi terminal beats the word Jewel", () => assert.equal(changiPlace("T3 Public, Level B2, near Jewel").lat, 1.3563));
test("from, to and days become dates", () => assert.deepEqual(expand({ id: "a", from: "2027-01-22", to: "2027-01-31", days: [5, 6, 0] }).dates, ["2027-01-22", "2027-01-23", "2027-01-24", "2027-01-29", "2027-01-30", "2027-01-31"]));
test("guide sites can't be the source", () => { assert.ok(GUIDES.test("https://www.sassymamasg.com/x")); assert.ok(!GUIDES.test("https://www.nparks.gov.sg/x")); });
