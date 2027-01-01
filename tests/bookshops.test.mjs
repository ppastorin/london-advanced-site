import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const baselines = JSON.parse(await readFile(new URL("config/shop-baselines.json", root), "utf8"));
const baseline = baselines.bookshops;

test("bookshop inventory is classified, bilingual and geographically usable", async () => {
  const data = JSON.parse(await readFile(new URL("dist/data/bookshops.json", root), "utf8"));
  assert.equal(data.count, baseline.approved_total);
  assert.equal(data.shops.length, baseline.approved_total);
  assert.ok(data.shops.length >= baseline.minimum_total, "unexpected bookshop record deletion");
  assert.equal(new Set(data.shops.map(shop => shop.id)).size, baseline.approved_total);
  assert.equal(new Set(data.shops.map(shop => shop.place_id)).size, baseline.approved_total);
  assert.ok(data.shops.every(shop => Number.isFinite(shop.lat) && Number.isFinite(shop.lon)));
  assert.ok(data.shops.every(shop => /^(?:1|1\/2|2|2\/3|3|3\/4)$/.test(String(shop.zone))));
  assert.ok(data.shops.every(shop => shop.description && shop.description_it && shop.source));
  assert.ok(data.shops.every(shop => Array.isArray(shop.specialism_tags) && Array.isArray(shop.feature_tags)));
  assert.ok(new Set(data.shops.map(shop => shop.type)).size >= baseline.minimum_types);
  assert.ok(data.shops.some(shop => shop.type === "second-hand"));
  assert.ok(data.shops.some(shop => shop.type === "rare-antiquarian"));
  assert.ok(data.shops.every(shop => Array.isArray(shop.type_tags) && shop.type_tags.includes(shop.type)));
  assert.equal(data.shops.filter(shop => shop.type_tags.includes("second-hand")).length, baseline.second_hand_total);
  for (const name of ["Any Amount of Books", "Henry Pordes Books"]) {
    const shop = data.shops.find(item => item.name === name);
    assert.deepEqual(shop.type_tags, ["rare-antiquarian", "second-hand"]);
  }
  assert.ok(data.shops.some(shop => shop.feature_tags.includes("cafe-food")));
  assert.ok(data.shops.some(shop => shop.feature_tags.includes("heritage-story")));
  assert.equal(data.shops.filter(shop => shop.ownership === "Oxfam").length, baseline.oxfam_total);
  for (const branch of ["Balham", "Camden", "Chiswick", "Crouch End", "Ealing", "Hampstead", "Highgate", "Kentish Town", "Muswell Hill", "Portobello", "Victoria"]) {
    assert.ok(data.shops.some(shop => shop.ownership === "Oxfam" && shop.branch.includes(branch)), `missing Oxfam ${branch}`);
  }
  assert.ok(!data.shops.some(shop => shop.ownership === "Oxfam" && shop.branch.includes("Wanstead")));
  assert.ok(!data.shops.some(shop => ["Bendico", "The Enchanted Spine"].includes(shop.name)));
});

test("bookshop tool provides EN/IT routes, combinable filters, map and directions", async () => {
  const [english, italian, app] = await Promise.all([
    readFile(new URL("dist/bookshops/index.html", root), "utf8"),
    readFile(new URL("dist/it/strumenti/librerie/index.html", root), "utf8"),
    readFile(new URL("dist/bookshops/bookshops.js", root), "utf8")
  ]);
  for (const html of [english, italian]) {
    assert.match(html, /class="site-nav"/);
    assert.match(html, /class="bookshop-nav-about"[^>]*data-bookshop-about/);
    assert.match(html, /id="radius"[^>]*max="5000"/);
    assert.match(html, /data-filter-group="type"/);
    assert.match(html, /data-filter-group="specialism"/);
    assert.match(html, /data-filter-group="feature"/);
    assert.match(html, /<label for="radius">/);
    assert.doesNotMatch(html, /class="bookshop-how"/);
    for (const group of ["specialism", "feature"]) {
      const disclosure = [...html.matchAll(/<details class="bookshop-refinement">([\s\S]*?)<\/details>/g)]
        .find(([, content]) => content.includes(`data-filter-count="${group}" hidden`));
      assert.ok(disclosure, `${group} has a collapsed disclosure and a selection count`);
      assert.ok(disclosure[1].includes(`data-filter-group="${group}"`));
    }
    assert.match(html, /id="bookshop-map"/);
    assert.match(html, /bookshops\.js\?v=20261212-multiselect-type/);
    assert.match(html, /bookshops-extra\.css\?v=20261211-compact-filters/);
    assert.equal((html.match(/bookshops-extra\.css/g) || []).length, 1);
    assert.match(html, /class="about-panel bookshop-about-panel"/);
  }
  assert.match(english, /<html lang="en-GB">/);
  assert.match(english, /Find the bookshop<br> that fits your interests\./);
  assert.match(italian, /<html lang="it-IT">/);
  assert.match(italian, /Trova la libreria<br> adatta ai tuoi interessi\./);
  assert.match(app, /fetch\("\/api\/bookshops/);
  assert.match(app, /\/api\/bookshop-geocode/);
  assert.match(app, /markerClusterGroup/);
  assert.match(app, /navigator\.geolocation/);
  assert.match(app, /google\.com\/maps\/dir/);
  assert.match(app, /state\.specialisms/);
  assert.match(app, /state\.features/);
  assert.match(app, /selectedMatch\(typeValues\(shop\),state\.types\)/);
});

test("Cloudflare routes bookshop API requests through the Worker", async () => {
  const config = await readFile(new URL("wrangler.jsonc", root), "utf8");
  assert.match(config, /"\/api\/bookshops"/);
  assert.match(config, /"\/api\/bookshop-geocode"/);
});

test("bookshop and charity endpoints use canonical D1 with static fail-safe exports", async () => {
  const worker = await readFile(new URL("worker/index.mjs", root), "utf8");
  assert.match(worker, /canonicalCollectionResponse\(request, env, "\/api\/bookshops"/);
  assert.match(worker, /canonicalCollectionResponse\(request, env, "\/api\/charity-shops"/);
  assert.match(worker, /X-London-Advanced-Data-Source/);
  assert.match(worker, /canonical-d1/);
  assert.match(worker, /static-fail-safe/);
  assert.doesNotMatch(worker, /source: "bookshops-static"/);
});

test("bookshop filters use a compact responsive layout", async () => {
  const [css, app] = await Promise.all([
    readFile(new URL("dist/bookshops/bookshops-extra.css", root), "utf8"),
    readFile(new URL("dist/bookshops/bookshops.js", root), "utf8")
  ]);
  assert.match(css, /\.bookshop-refinements \{[^}]*align-items: start/);
  assert.match(css, /\.bookshop-controls:not\(\.mobile-open\) \{ visibility: hidden/);
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*bookshop-controls \{ position: fixed/);
  assert.match(css, /mobile-filter-scroll \{ display: block; flex: 1 1 auto; min-height: 0;[\s\S]*overflow-y: auto/);
  assert.match(css, /mobile-filter-footer \{ position: relative;[\s\S]*flex: 0 0 auto/);
  assert.doesNotMatch(css, /mobile-filter-apply \{ position: fixed/);
  assert.doesNotMatch(css, /bookshop-mobile-toolbar \{ position: sticky/);
  assert.match(css, /bookshop-search \{ position: relative; display: grid; grid-template-columns: minmax\(0,1fr\) 46px 46px/);
  assert.match(css, /bookshop-search-row \{ display: contents; \}/);
  assert.match(css, /location-button \{ position: relative;[\s\S]*grid-column: 2; grid-row: 1; width: 46px; min-height: 46px/);
  assert.match(css, /bookshop-search-row button::before \{ content: "";[\s\S]*border: 2px solid #fff/);
  assert.match(css, /location-button::before \{ content: "";[\s\S]*border: 2px solid #fff/);
  assert.match(css, /bookshop-map-wrap \{ position: relative; top: auto; margin: 0/);
  assert.match(css, /mobile-map-view \.bookshop-results \{ display: none/);
  assert.match(css, /leaflet-control-zoom a[\s\S]*width: 44px/);
  assert.match(app, /function initMobileUI\(\)/);
  assert.match(app, /data-mobile-view="map"/);
  assert.match(app, /mobile-filter-apply/);
  assert.match(app, /while\(controls\.firstChild\)filterScroll\.append\(controls\.firstChild\)/);
  assert.match(app, /footer\.append\(apply\);controls\.append\(footer\)/);
  assert.match(app, /if\(!isMobile\(\)\).*scrollIntoView/);
});
