import assert from "node:assert/strict";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { addWorldCuisinesNavigation, buildWorldCuisines } from "../scripts/build-world-cuisines.mjs";
import { externalLink, matchesVenues, mealPrice, publicCatalogue, venuePlaces } from "../world-cuisines/catalogue.mjs";
import { geographicLabel } from "../world-cuisines/copy.mjs";

const source = JSON.parse(await readFile("content/world-cuisines/catalogue.json", "utf8"));
const catalogue = publicCatalogue(source);

test("retains the reviewed catalogue and canonical cuisine labels", () => {
  assert.equal(catalogue.length, 110);
  assert.deepEqual(catalogue.map(venue => venue.id), source.map(venue => venue.id));
  assert.equal(new Set(catalogue.map(venue => venue.id)).size, 110);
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

const variants = [
  ["en", "en-GB", "/world-cuisines/", "/day-trips/", "/journal/london-food-markets-beyond-borough/", "/markets/"],
  ["it", "it-IT", "/it/cucine-del-mondo/", "/it/strumenti/gite-da-londra/", "/it/journal/mercati-gastronomici-londra-oltre-borough/", "/it/strumenti/mercati/"],
];

test("builds the bilingual directory, with canonical URLs and a modal guide", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "la-world-cuisines-"));
  try {
    await buildWorldCuisines({ output });
    for (const [locale, language, route, , article, markets] of variants) {
      const html = await readFile(path.join(output, route, "index.html"), "utf8");
      assert.ok(html.includes(`lang="${language}"`));
      assert.ok(html.includes(`rel="canonical" href="https://www.londonadvanced.com${route}"`));
      assert.match(html, /content="index,follow,max-image-preview:large"/);
      assert.match(html, /type="range".*aria-describedby="wc-price-note"/);
      assert.match(html, /aria-haspopup="dialog" aria-controls="wc-about"/);
      const about = html.match(/<dialog class="wc-dialog" id="wc-about"[\s\S]*?<\/dialog>/)?.[0];
      assert.ok(about, `About dialog for ${locale}`);
      assert.match(about, locale === "it" ? /cucina uigura dello Xinjiang/ : /Uyghur cooking from Xinjiang/);
      assert.ok(html.includes(`href="${article}"`));
      assert.ok(html.includes(`href="${markets}"`));
    }
    await access(path.join(output, "world-cuisines", "leaflet.js"));
    assert.deepEqual(JSON.parse(await readFile(path.join(output, "data/world-cuisines/catalogue.json"), "utf8")), catalogue);
    await buildWorldCuisines({ output, indexable: false });
    for (const [, , route] of variants) {
      assert.match(await readFile(path.join(output, route, "index.html"), "utf8"), /content="noindex,nofollow"/);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("adds the guide to every menu carrying Day Trips, including legacy public headers", async () => {
  for (const [locale, language, route, dayTrips] of variants) {
    const relative = `${route.slice(1)}index.html`;
    const sample = `<html lang="${language}"><header class="search-header"><a data-day-trips-nav href="${dayTrips}">Day Trips</a></header></html>`;
    const injected = addWorldCuisinesNavigation(sample, relative);
    assert.ok(injected.includes(`href="${route}" aria-current="page"`));
    assert.equal(addWorldCuisinesNavigation(injected, relative), injected);
    assert.equal(addWorldCuisinesNavigation(sample, "studio/index.html"), sample);

    for (const file of await readdir("dist", { recursive: true })) {
      if (!file.endsWith(".html") || file.startsWith("studio/")) continue;
      const html = await readFile(path.join("dist", file), "utf8");
      if (!new RegExp(`<html[^>]+lang="${locale}(?:-|")`).test(html)) continue;
      const header = html.match(/<header class="(?:site-nav(?: legal-nav)?|portal-nav|search-header|calendar-nav)">[\s\S]*?<\/header>/)?.[0];
      if (!header?.includes(`href="${dayTrips}"`)) continue;
      assert.ok(header.includes(`href="${route}"`), `Missing World Cuisines navigation in ${file}`);
    }
  }
});

test("publishes the guide and every stable venue in both site search indexes", async () => {
  const sitemap = await readFile("dist/sitemap.xml", "utf8");
  for (const [locale, , route] of variants) {
    const html = await readFile(path.join("dist", route, "index.html"), "utf8");
    const inSitemap = sitemap.includes(`<loc>https://www.londonadvanced.com${route}</loc>`);
    assert.equal(inSitemap, !html.includes('content="noindex,nofollow"'));
    const { records } = JSON.parse(await readFile(`dist/data/search-index.${locale}.json`, "utf8"));
    assert.ok(records.some(record => record.id === `tool:world-cuisines:${locale}` && record.url === route));
    const resultUrls = records.filter(record => record.type === "restaurant").map(record => record.url);
    assert.deepEqual(resultUrls, catalogue.map(venue => `${route}?venue=${venue.id}`));
  }
});

test("uses a cuisine-specific homepage icon instead of the London by Mood artwork", async () => {
  for (const file of ["dist/content.js", "dist/it/content.js"]) {
    const source = await readFile(file, "utf8");
    const entry = source.match(/id["']?:\s*["']world-cuisines["'][\s\S]*?icon["']?:\s*["']([^"']+)["']/)?.[1];
    assert.equal(entry, "cuisine", file);
  }
  const app = await readFile("dist/app.js", "utf8");
  assert.match(app, /cuisine:\s*'<svg/);
  assert.match(app, /cuisine:\s*`<svg class="cuisine-globe"/);
});

test("review ratings have five required, labelled choices per category in both languages and restore saved scores", async () => {
  const { createRatingFields } = await import("../dist/world-cuisines/reviews.mjs");
  const { reviewCopy } = await import("../world-cuisines/review-copy.mjs");
  const make = (tag, text, className) => ({
    tag, text, className, children: [],
    append(...children) { this.children.push(...children); },
  });
  const draft = { overall: 5, location: 2, variety: 4, quality: 3, value: 1 };
  for (const t of Object.values(reviewCopy)) {
    for (const saved of [undefined, draft]) {
      const fields = createRatingFields(t, saved, make);
      assert.equal(fields.children[0].text, t.choose);
      const groups = fields.children.slice(1);
      assert.equal(groups.length, 5);
      Object.entries(t.scores).forEach(([name, title], index) => {
        const field = groups[index];
        assert.equal(field.tag, "fieldset");
        assert.deepEqual([field.children[0].tag, field.children[0].text], ["legend", title]);
        const choices = field.children[1].children;
        assert.equal(choices.length, 5);
        choices.forEach((choice, i) => {
          assert.equal(choice.tag, "label");
          const [input, visible] = choice.children;
          assert.equal(input.tag, "input");
          assert.equal(input.type, "radio");
          assert.equal(input.name, name);
          assert.equal(input.required, true);
          assert.equal(input.value, String(i + 1));
          assert.equal(visible.text, input.value);
          assert.equal(input.checked, saved?.[name] === i + 1);
        });
      });
    }
  }
});
