import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { addWorldCuisinesPreviewNavigation, buildWorldCuisines, worldCuisinesBuildOptions } from "../scripts/build-world-cuisines.mjs";
import { externalLink, matchesVenues, mealPrice, publicCatalogue, venuePlaces } from "../world-cuisines/catalogue.mjs";
import { geographicLabel } from "../world-cuisines/copy.mjs";

const source = JSON.parse(await readFile("content/world-cuisines/catalogue.json", "utf8"));
const catalogue = publicCatalogue(source);

test("retains the reviewed catalogue and canonical cuisine labels", () => {
  assert.equal(catalogue.length, 108);
  assert.deepEqual(catalogue.map(venue => venue.id), source.map(venue => venue.id));
  assert.equal(new Set(catalogue.map(venue => venue.id)).size, 108);
  const places = new Set(catalogue.flatMap(venuePlaces));
  for (const label of ["St Lucia", "Turkey", "Nordic countries", "Armenia", "Latvia", "Lithuania", "Baltic states", "Caribbean"]) {
    assert.ok(places.has(label), label);
  }
  for (const alternate of ["St Lucian", "Saint Lucia", "Saint Lucian", "Turkish", "Scandinavia (plant-based adaptation)"]) {
    assert.ok(!places.has(alternate), alternate);
  }
  const filipino = matchesVenues(catalogue, { place: "Philippines" });
  assert.equal(filipino.length, 18);
  const venue = filipino[0];
  const filtered = matchesVenues(catalogue, { continent: venue.continent, place: "Philippines", area: venue.area });
  assert.ok(filtered.some(result => result.id === venue.id));
  assert.ok(filtered.every(result => result.area === venue.area && venuePlaces(result).includes("Philippines")));
  assert.equal(matchesVenues(catalogue, { place: "Philippines", search: "filippine" },
    name => geographicLabel(name, "it")).length, 18);
});

test("uses the reported meal price, includes equality and excludes missing prices only for a budget", () => {
  const evidenced = catalogue.find(venue => venue.total === "25.31");
  const estimate = catalogue.find(venue => !venue.total && mealPrice(venue));
  const unknown = catalogue.find(venue => mealPrice(venue) === null);
  const includes = (venue, filter) => matchesVenues(catalogue, filter).some(result => result.id === venue.id);
  assert.equal(mealPrice(evidenced), 25.31);
  assert.equal(mealPrice(estimate), Number(estimate.legacyHigh));
  for (const venue of [evidenced, estimate]) {
    assert.equal(includes(venue, { budget: mealPrice(venue) }), true);
    assert.equal(includes(venue, { budget: mealPrice(venue) - 0.01 }), false);
  }
  assert.equal(includes(unknown, {}), true);
  assert.equal(includes(unknown, { budget: 100 }), false);
  assert.equal(includes(estimate, { menuOnly: true }), false);
  for (const [i, item] of matchesVenues(catalogue, { order: "price" }).entries()) {
    if (i === 0) assert.equal(mealPrice(item), Math.min(...catalogue.map(venue => mealPrice(venue) ?? Infinity)));
  }
});

test("validates stable IDs and exposes only the public catalogue fields and supported links", () => {
  assert.throws(() => publicCatalogue([source[0], source[0]]), /venue ID/);
  assert.throws(() => publicCatalogue([{ ...source[0], id: undefined }]), /venue ID/);
  assert.throws(() => publicCatalogue([{ ...source[0], coordinates: [48.8, 2.4] }]), /London postcode/);
  assert.equal(externalLink("https://example.com/menu"), "https://example.com/menu");
  assert.equal(externalLink("mailto:info@example.com"), "");
  const [projected] = publicCatalogue([{ ...source[0], listingSource: "editorial note" }]);
  assert.equal(projected.listingSource, undefined);
});

test("builds bilingual preview pages and assets and removes them with preview disabled", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "la-world-cuisines-"));
  try {
    await buildWorldCuisines({ preview: true, output });
    for (const [locale, route, dayTrips] of [
      ["en-GB", "world-cuisines", "/day-trips/"],
      ["it-IT", "it/cucine-del-mondo", "/it/strumenti/gite-da-londra/"],
    ]) {
      const html = await readFile(path.join(output, route, "index.html"), "utf8");
      assert.ok(html.includes(`lang="${locale}"`));
      assert.match(html, /content="noindex,nofollow"/);
      assert.match(html, /type="range"/);
      assert.match(html, /aria-describedby="wc-price-note"/);
      const italian = locale === "it-IT";
      assert.match(html, italian ? /altre fonti pubblicate/ : /desk research/);
      const about = html.match(/<details class="wc-about" id="about">[\s\S]*?<\/details>/)?.[0];
      assert.ok(about, `About section for ${locale}`);
      assert.match(about, italian ? /Informazioni sulla guida/ : /About this guide/);
      assert.match(about, italian ? /cucina uigura dello Xinjiang/ : /Uyghur cooking from Xinjiang/);
      assert.match(about, italian ? /href="\/it\/account\/\?flow=signup"/ : /href="\/account\/\?flow=signup"/);
      assert.ok(html.indexOf('id="about"') < html.indexOf('id="wc-filters"'));
      const menu = `<html lang="${locale}"><header class="site-nav"><a href="${dayTrips}">Day Trips</a></header></html>`;
      const injected = addWorldCuisinesPreviewNavigation(menu, `${route}/index.html`);
      assert.ok(injected.includes(`href="/${route}/" aria-current="page"`));
      assert.equal(addWorldCuisinesPreviewNavigation(injected, `${route}/index.html`), injected);
      assert.equal(addWorldCuisinesPreviewNavigation(injected, `${route}/index.html`, false), menu);
      assert.equal(addWorldCuisinesPreviewNavigation(menu, "studio/index.html"), menu);
    }
    await access(path.join(output, "world-cuisines", "leaflet.js"));
    assert.deepEqual(JSON.parse(await readFile(path.join(output, "data/world-cuisines/catalogue.json"), "utf8")), catalogue);
    await buildWorldCuisines({ output });
    for (const route of ["world-cuisines", "it/cucine-del-mondo", "data/world-cuisines"]) {
      await assert.rejects(access(path.join(output, route)), { code: "ENOENT" });
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("enables unindexed assets only for the dedicated Workers Builds branch or an explicit preview flag", () => {
  const branch = "codex/world-cuisines-staging";
  assert.deepEqual(worldCuisinesBuildOptions([], { WORKERS_CI: "1", WORKERS_CI_BRANCH: branch }),
    { preview: true, indexable: false });
  assert.deepEqual(worldCuisinesBuildOptions([], { WORKERS_CI_BRANCH: branch }),
    { preview: false, indexable: false });
  assert.deepEqual(worldCuisinesBuildOptions([], { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }),
    { preview: false, indexable: false });
  assert.deepEqual(worldCuisinesBuildOptions([], { WORKERS_CI: "1", WORKERS_CI_BRANCH: "codex/other-preview" }),
    { preview: false, indexable: false });
  assert.deepEqual(worldCuisinesBuildOptions(["--world-cuisines-staging"], {}),
    { preview: true, indexable: false });
  assert.deepEqual(worldCuisinesBuildOptions(["--world-cuisines-public"], {}),
    { preview: true, indexable: true });
});
