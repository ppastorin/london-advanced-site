import assert from "node:assert/strict";
import {readdir, readFile} from "node:fs/promises";
import test from "node:test";
import {availableDate, catalogueIndex, londonToday, minutesOf, railTicketLink, searchTrips} from "../day-trips/engine.mjs";

import {journeyPins, osmLink} from "../day-trips/map.mjs";

const catalogue = JSON.parse(await readFile("content/day-trips/catalogue.json", "utf8"));
const timetable = JSON.parse(await readFile("content/day-trips/timetable.json", "utf8"));
const index = catalogueIndex(catalogue);
const dates = Object.keys(timetable.dates);
const sample = (filters = {}) => searchTrips(index, timetable, {date: dates[0], minutes: 180, ...filters});

test("December draft batch resolves all 13 places with visitor details and provenance", async () => {
  const batch = JSON.parse(await readFile("content/day-trips/imports/825d18d0600519b51f41.json", "utf8"));
  assert.equal(batch.status, "published");
  assert.equal(batch.candidates.length, 13);
  assert.deepEqual(batch.pending, []);
  for (const candidate of batch.candidates) {
    const destination = catalogue.destinations.find(place => place.id === candidate.destinationId);
    assert.equal(destination.import.row, candidate.row);
    assert.equal(destination.access.status, "configured");
    assert.ok(destination.description.en && destination.description.it);
    assert.ok(destination.themes.length && destination.website.startsWith("https://"));
    assert.ok(destination.distance.km > 0);
    assert.equal(destination.distance.basis, "straight-line");
    assert.ok(catalogue.pois.some(poi => poi.destination === destination.id && poi.website));
  }
});

test("rural journeys use dated connections and require buses in both directions", () => {
  for (const id of ["cirencester", "wells-somerset", "avebury"]) {
    const trip = sample({date: "2026-12-12"}).find(trip => trip.id === id);
    assert.ok(trip, id);
    assert.ok(trip.plan.outward.some(leg => leg[4] === "bus"));
    assert.ok(trip.plan.return.some(leg => leg[4] === "bus"));
    assert.ok(!sample({date: "2026-12-12", railOnly: true}).some(trip => trip.id === id));
  }
  const bibury = catalogue.destinations.find(place => place.id === "bibury");
  assert.ok(bibury.access.paths.some(path => path.includes("SWI") && path.includes("BUS_CIRENCESTER")));
  assert.ok(bibury.access.paths.some(path => path.includes("KEM")));
});

test("walking gateways reserve time for both walks and Cheddar has no false qualifying plan", () => {
  for (const id of ["brooklands-museum", "ashridge-estate", "ivinghoe-beacon"]) {
    const trip = sample({date: "2026-12-02"}).find(trip => trip.id === id);
    assert.ok(trip, id);
    const access = trip.visits[0].access;
    assert.ok(access.note.en && access.note.it && access.source);
    assert.ok(trip.plan.return[0][2] - trip.plan.outward.at(-1)[3] >= 180 + 2 * access.walk.minutes);
  }
  for (const id of ["bibury", "cheddar-gorge"]) assert.ok(!timetable.profiles.some(profile => profile[id]));
});

test("every imported row has a unique destination or sight and all references resolve", () => {
  const rows = [...catalogue.destinations, ...catalogue.pois].flatMap(place => place.sourceRows);
  assert.deepEqual(rows.sort((a, b) => a - b), Array.from({length: 105}, (_, i) => i + 1));
  const duplicate = catalogue.pois.find(poi => poi.id === "hatfield-house");
  assert.deepEqual(duplicate.sourceRows, [48, 75]);
  assert.ok(index.every(trip => trip.visits.every(visit => visit.id) &&
    trip.themes.every(theme => catalogue.themes.includes(theme))));
});

test("production pages retain rail attribution and exclude the exact release URL", async () => {
  const paths = ["day-trips/index.html", "it/strumenti/gite-da-londra/index.html",
    "day-trips/app.mjs", "data/day-trips/timetable.json"];
  assert.ok(timetable.source.url);
  for (const path of paths) {
    const body = await readFile(`dist/${path}`, "utf8");
    assert.ok(!body.includes(timetable.source.url), path);
    if (path.endsWith(".html")) {
      assert.match(body, /<meta name="robots" content="index,follow/);
      assert.match(body, /https:\/\/planarnetwork\.github\.io\/gb-transit\/feeds\/using-this-data\/#sources-and-licences/);
    }
  }
  const published = JSON.parse(await readFile("dist/data/day-trips/timetable.json", "utf8"));
  const expected = structuredClone(timetable);
  delete expected.source.url;
  assert.deepEqual(published, expected);
});

test("every destination and sight has a secure visitor link and POI pins carry it", () => {
  for (const place of [...catalogue.destinations, ...catalogue.pois]) {
    assert.equal(new URL(place.website).protocol, "https:", place.id);
  }
  const cavesTrip = sample().find(trip => trip.id === "chislehurst");
  const cavesPin = journeyPins(cavesTrip, timetable.stops).find(pin => pin.id === "chislehurst-caves");
  assert.equal(new URL(cavesPin.website).hostname, "chislehurst-caves.co.uk");
});

test("date, terminal, theme and cumulative time filters use the selected departure", () => {
  assert.equal(availableDate(dates, "2026-12-01", "0"), "2026-12-06");
  assert.equal(londonToday(new Date("2026-07-01T23:30:00Z")), "2026-07-02");
  assert.equal(availableDate(dates, "2027-03-01"), undefined);
  assert.deepEqual(sample({date: "2026-12-25"}), []);
  const find = (id, filters) => sample(filters).find(trip => trip.id === id);
  assert.equal(find("frome").band, 120);
  assert.equal(find("frome", {date: "2026-12-05"}).band, 180);
  assert.equal(find("frome", {date: "2026-12-05", minutes: 120}), undefined);
  assert.equal(find("oxford", {terminal: "PAD", minutes: 60}).band, 60);
  assert.equal(find("oxford", {terminal: "WAT", minutes: 60}), undefined);
  assert.ok(sample({themes: ["coast"], minutes: 120}).every(result =>
    result.themes.includes("coast") && result.minutes <= 120));
});

test("multiple themes return the union once, and clearing themes restores all trips", () => {
  const search = themes => sample({themes, date: "2026-12-02", minutes: 120}).map(trip => trip.id);
  const coast = search(["coast"]);
  const villages = search(["villages"]);
  assert.ok(coast.some(id => !villages.includes(id)));
  assert.ok(villages.some(id => !coast.includes(id)));
  const combined = search(["coast", "villages"]);
  assert.deepEqual([...combined].sort(), [...new Set([...coast, ...villages])].sort());
  assert.deepEqual(search([]), search(undefined));
});

test("bus itineraries count connection waits and disappear when buses are excluded", () => {
  const find = filters => sample(filters).find(trip => trip.id === "stonehenge");
  const stonehenge = find();
  assert.ok(stonehenge.minutes > 120 && stonehenge.minutes <= 180);
  assert.equal(stonehenge.plan.outward.at(-1)[4], "bus");
  assert.equal(stonehenge.minutes, minutesOf(stonehenge.plan.outward));
  assert.ok(stonehenge.minutes > stonehenge.plan.outward.reduce((sum, leg) => sum + leg[3] - leg[2], 0));
  assert.equal(find({railOnly: true}), undefined);
  assert.equal(find({minutes: 120}), undefined);
});

test("village group has both visits, local train and same-day return", () => {
  const trips = sample({themes: ["villages"]});
  const trip = trips.find(result => result.id === "darent-valley-villages");
  assert.ok(trip);
  assert.deepEqual(trip.visits.map(place => place.id), ["eynsford", "shoreham-kent"]);
  assert.equal(trip.plan.local[0][0], "EYN");
  assert.equal(trip.plan.return[0][0], "SEH");
  assert.ok(trip.plan.return[0][2] - trip.plan.local.at(-1)[3] >= 105);
});

test("all rendered plans use valid stops, non-overlapping legs and usable return windows", () => {
  for (const profile of timetable.profiles) {
    for (const [id, options] of Object.entries(profile)) {
      const trip = index.find(candidate => candidate.id === id);
      assert.ok(trip, id);
      for (const [out, local, back] of options) {
        const outward = out.map(id => timetable.legs[id]);
        const between = local.map(id => timetable.legs[id]);
        const returning = back.map(id => timetable.legs[id]);
        for (const stage of [outward, between, returning]) {
          assert.ok(stage.slice(1).every((leg, i) => leg[0] === stage[i][1] && leg[2] >= stage[i][3]));
          for (const [origin, dest, dep, arr, , , via, boarding = []] of stage) {
            assert.ok([origin, dest, ...via, ...boarding].every(code => timetable.stops[code]?.point.length === 2));
            assert.ok(arr > dep);
          }
        }
        assert.ok(minutesOf(outward) <= 180);
        assert.ok(outward[0][2] >= 480 && outward[0][2] <= 660);
        assert.ok(returning.at(-1)[3] <= 1410);
        assert.equal(outward[0][0], returning.at(-1)[1]);
        if (between.length) {
          assert.ok(between[0][2] - outward.at(-1)[3] >= trip.minVisitMinutes[0]);
          assert.ok(returning[0][2] - between.at(-1)[3] >= trip.minVisitMinutes[1]);
        } else assert.ok(returning[0][2] - outward.at(-1)[3] >= 180);
      }
    }
  }
});

test("rail timetable and OpenStreetMap links include the relevant inputs", () => {
  const rail = new URL(railTicketLink("WAT", "SAL", "2026-12-01", 500));
  assert.equal(rail.hostname, "www.nationalrail.co.uk");
  assert.equal(rail.searchParams.get("leavingDate"), "011226");
  assert.equal(rail.searchParams.get("leavingHour"), "08");
  assert.equal(rail.searchParams.get("leavingMin"), "15");
  const map = new URL(osmLink({point: [-1.8, 51.2]}));
  assert.equal(map.hostname, "www.openstreetmap.org");
  assert.equal(map.searchParams.get("mlat"), "51.2");
  assert.equal(map.searchParams.get("mlon"), "-1.8");
});

test("expanded bus corridors expose the actual stops for both directions on the pin map", () => {
  const shere = sample({date: "2026-12-02"}).find(trip => trip.id === "shere");
  assert.ok(shere);
  const [train, bus] = shere.plan.outward;
  assert.equal(bus[4], "bus");
  assert.ok(bus[2] - train[3] >= 12);
  const pins = journeyPins(shere, timetable.stops);
  assert.ok(pins.some(pin => pin.kind === "place" && pin.name === "Shere"));
  assert.ok(bus[7].every(id => pins.some(pin => pin.kind === "stop" && pin.id === id)));
  assert.ok(shere.plan.return[0][7].every(id => pins.some(pin => pin.id === id)));
  assert.ok(!sample({date: "2026-12-02", railOnly: true}).some(trip => trip.id === "shere"));
});

test("Day Trips is discoverable on both homepages and in the public site navigation", async () => {
  const routes = {en: "/day-trips/", it: "/it/strumenti/gite-da-londra/"};
  const sitemap = await readFile("dist/sitemap.xml", "utf8");
  for (const locale of ["en", "it"]) {
    assert.ok(sitemap.includes(`<loc>https://www.londonadvanced.com${routes[locale]}</loc>`), locale);
    const homepage = await readFile(locale === "en" ? "dist/index.html" : "dist/it/index.html", "utf8");
    assert.ok(homepage.match(/<div class="app-grid">[\s\S]*?<\/section>/)?.[0]
      .includes(`href="${routes[locale]}"`), locale);
    const searchIndex = JSON.parse(await readFile(`dist/data/search-index.${locale}.json`, "utf8"));
    assert.ok(searchIndex.records.some(record => record.id === `tool:day-trips:${locale}` && record.url === routes[locale]), locale);
  }

  const files = await readdir("dist", {recursive: true});
  const standaloneHeaders = /^(?:site-nav(?: legal-nav)?|search-header|calendar-nav|portal-nav)$/;
  let checked = 0;
  for (const file of files.filter(file => file.endsWith(".html"))) {
    const html = await readFile(`dist/${file}`, "utf8");
    const locale = /<html[^>]* lang="it/.test(html) ? "it" : "en";
    const header = html.match(/<header class="([^"]+)">[\s\S]*?<\/header>/);
    if (!header || !standaloneHeaders.test(header[1])) continue;
    const panels = [...header[0].matchAll(/<div class="[^"]*\b(?:tools-menu-panel|mobile-menu-panel|portal-tools-panel|portal-mobile-panel)\b[^"]*">([\s\S]*?)<\/div>/g)];
    const menus = panels.length ? panels.map(panel => panel[1]) : [header[0]];
    for (const menu of menus) {
      assert.equal(menu.split(`href="${routes[locale]}"`).length - 1, 1, file);
      assert.ok(!menu.includes(`href="${routes[locale === "en" ? "it" : "en"]}"`), file);
    }
    checked++;
  }
  assert.ok(checked > 0);
});

test("mobile journey options use one column so date controls cannot overlap", async () => {
  const css = await readFile("day-trips/day-trips.css", "utf8");
  const mobile = css.match(/@media \(max-width: 740px\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(mobile);
  assert.match(mobile, /\.dt-options > div \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.doesNotMatch(mobile, /\.dt-options > div \{ grid-template-columns: repeat\(2,/);
});
