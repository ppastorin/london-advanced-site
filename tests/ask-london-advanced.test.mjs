import test from "node:test";
import assert from "node:assert/strict";
import { marketDestination, resolveQuestion } from "../search/ask.mjs";

const saturday = new Date("2026-12-12T14:00:00Z");

test("market questions preserve the selected area and restrict the calendar to one day", () => {
  const request = resolveQuestion("Which markets are on in west London next Sunday?", "en", saturday);
  assert.equal(request.area, "West");
  assert.equal(request.date, "2026-12-20");
  const url = new URL(marketDestination(request), "https://www.londonadvanced.com");
  assert.equal(url.pathname, "/markets/");
  assert.equal(url.searchParams.get("from"), request.date);
  assert.equal(url.searchParams.get("until"), request.date);
  assert.equal(url.hash, "#wknd-market-results");
  assert.equal(resolveQuestion("West London markets on Sunday", "en", saturday).area, "West");
});

test("Italian market questions use the London date and Italian destination", () => {
  const lateUtc = new Date("2026-07-18T23:10:00Z");
  const request = resolveQuestion("Mercatini a Londra ovest oggi", "it", lateUtc);
  assert.equal(request.area, "West");
  assert.equal(request.date, "2026-07-19");
  assert.match(marketDestination(request), /^\/it\/strumenti\/mercati\//);
});

test("unresolved market dates request a date and keep named places", () => {
  const request = resolveQuestion("Markets in Chiswick on 20 December", "en", saturday);
  assert.equal(request.needsDate, true);
  assert.equal(request.marketQuery, "Chiswick");
  assert.match(marketDestination(request, "2026-12-20"), /q=Chiswick&from=2026-12-20&until=2026-12-20/);
  assert.equal(resolveQuestion("Markets in west London on 2026-02-30", "en", saturday).needsDate, true);
});

test("charity shop searches hand off an explicit place or request for location", () => {
  assert.equal(resolveQuestion("Look for the charity shops near me with London Advanced", "en").url, "/charity-shops/#nearby=1");
  const result = resolveQuestion("Find charity shops near King's Cross", "en");
  assert.equal(new URLSearchParams(result.url.split("#")[1]).get("place"), "King's Cross");
  assert.equal(resolveQuestion("Negozi solidali vicino a me", "it").url, "/it/strumenti/negozi-di-beneficenza/#nearby=1");
});

test("general queries still search the catalogue", () => {
  assert.deepEqual(resolveQuestion("Find the Parkland Walk itinerary", "en"), { kind: "search", query: "Parkland Walk" });
  assert.deepEqual(resolveQuestion("Trova l’itinerario di Parkland Walk", "it"), { kind: "search", query: "Parkland Walk" });
  assert.deepEqual(resolveQuestion("Camden Market", "en"), { kind: "search", query: "Camden Market" });
  assert.equal(resolveQuestion("Article about London’s food markets", "en").kind, "search");
});
