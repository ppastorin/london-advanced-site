import { classify, isCityWearEligible } from "../worker/meteo-dress-products.mjs";
import { normalizeMetOfficeForecast } from "../worker/meteo-dress-weather.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("Meteo Dress uses the protected Worker feed", () => {
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  const html = fs.readFileSync("dist/meteo-dress/index.html", "utf8");
  const worker = fs.readFileSync("worker/index.mjs", "utf8");
  const config = fs.readFileSync("wrangler.jsonc", "utf8");
  assert.match(app, /fetch\("\/api\/meteo-dress-products"/);
  assert.doesNotMatch(app, /maxisport-products\.json/);
  assert.match(worker, /handleMeteoDressProducts/);
  assert.match(config, /\/api\/meteo-dress-products/);
  assert.match(html, /Pubblicità – link affiliati/);
  assert.equal(fs.existsSync("dist/meteo-dress/maxisport-products.json"), false);
});

test("warm-weather safeguards remain in the recommender", () => {
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  assert.match(app, /isGlove && calc\.effective > 5/);
  assert.match(app, /isColdHeadwear && calc\.effective > 9/);
  assert.match(app, /picks\.slice\(0,4\)/);
});

test("recommendations keep product families distinct across primary and fallback slots", () => {
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  assert.match(app, /function productFamilyKey/);
  assert.match(app, /const isNewFamily/);
  assert.match(app, /isNewFamily\(p\)/);
  assert.doesNotMatch(app, /const remaining = productCatalog/);
});

test("feed taxonomy rejects phone holders and classifies fleece gloves as accessories", () => {
  const common = {
    search_price: "19.95",
    aw_deep_link: "https://www.awin1.com/example",
    merchant_image_url: "https://example.com/product.jpg",
    merchant_product_id: "sku"
  };
  assert.equal(classify({
    ...common,
    product_name: "Running Nike Fascia Braccio Porta Smartphone",
    merchant_product_category_path: "Sport > Running > Accessori"
  }), null);
  assert.equal(classify({
    ...common,
    product_name: "Running Nike Guanti Pile Tech Fleece",
    merchant_product_category_path: "Sport > Running > Accessori > Guanti",
    "Fashion:suitable_for": "male"
  })?.type, "accessorio");
  assert.deepEqual(classify({
    ...common,
    product_name: "Sci Reusch Guanti Travis Gtx Ragazzo",
    merchant_product_category_path: "Sport > Sci > Guanti"
  })?.sections, ["bambino"]);
  assert.deepEqual(classify({
    ...common,
    product_name: "Sci Reusch Guanti Ben Baby",
    merchant_product_category_path: "Sport > Sci > Guanti"
  })?.sections, ["bambino"]);
});


test("city-wear taxonomy excludes specialist equipment by category, not by individual SKU", () => {
  const common = {
    search_price: "249.95",
    aw_deep_link: "https://www.awin1.com/example",
    merchant_image_url: "https://example.com/product.jpg",
    merchant_product_id: "sku",
    "Fashion:suitable_for": "male"
  };
  const technicalFootwear = [
    ["Snowboard Dc Shoes Scarponi Premier Hybrid Boa®", "Sport > Snowboard > Scarponi"],
    ["Salomon S/Pro Alpha", "Sport > Sci > Scarponi uomo"],
    ["Scarpe Shimano RC5", "Sport > Ciclismo > Calzature"],
    ["Adidas Predator League", "Sport > Calcio > Scarpe"]
  ];
  for (const [product_name, merchant_product_category_path] of technicalFootwear) {
    assert.equal(classify({ ...common, product_name, merchant_product_category_path }), null);
  }
  assert.equal(isCityWearEligible("sport > snowboard > scarponi", "scarpe"), false);
  assert.equal(classify({
    ...common,
    product_name: "Sneaker Uomo in pelle Chelsea",
    merchant_product_category_path: "Moda > Uomo > Calzature"
  })?.type, "scarpe");
});

test("sport taxonomy stays distinct while city styles remain usable as fallbacks", () => {
  const common = {
    search_price: "99.95",
    aw_deep_link: "https://www.awin1.com/example",
    merchant_image_url: "https://example.com/product.jpg",
    merchant_product_id: "sku"
  };
  assert.deepEqual(classify({
    ...common,
    product_name: "Scarpe Running Uomo",
    merchant_product_category_path: "Sport > Running > Scarpe"
  })?.styles, ["sportivo"]);
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  assert.match(app, /function styleCompatibility/);
  assert.match(app, /isSpecialistSport && selectedStyle !== "sportivo"/);
  assert.match(app, /styleFit === 2 \? 5 : 1/);
  assert.doesNotMatch(app, /!product\.styles\.includes\(profile\.style\)\) return -100/);
});


test("catalogue sampling is balanced by outfit role instead of feed order", () => {
  const worker = fs.readFileSync("worker/meteo-dress-products.mjs", "utf8");
  assert.match(worker, /MAX_PRODUCTS_PER_TYPE = 300/);
  assert.match(worker, /productCounts\.get\(item\.type\)/);
  assert.doesNotMatch(worker, /products\.size < MAX_PRODUCTS/);
});

test("recommendations use staged weather fallbacks and can fill four diverse slots", () => {
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  assert.match(app, /productScore\(p,profile,calc,type,true\)/);
  assert.match(app, /strict\.find[\s\S]*fallback\.find/);
  assert.match(app, /picks\.length < 4/);
  assert.match(app, /sameType < 2/);
  assert.match(app, /isNewFamily\(p\)/);
});


test("four-result invariant has uncapped and cross-role catalogue fallbacks", () => {
  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  assert.match(app, /const roleFallbackPool/);
  assert.match(app, /function catalogueFallbackScore/);
  assert.match(app, /const catalogueFallbackPool/);
  assert.match(app, /if \(picks\.length < 4\)/);
  const fallbackPasses = app.match(/if \(picks\.length < 4\)/g) || [];
  assert.ok(fallbackPasses.length >= 3);
  assert.match(app, /if \(isNewFamily\(p\)\) picks\.push\(p\)/);
});


test("Meteo Dress loads seven normalized days from the protected Met Office endpoint", () => {
  const start = new Date("2026-10-20T00:00:00Z");
  const timeSeries = [];
  for (let day = 0; day < 7; day += 1) {
    for (const hour of [0, 3, 6, 9, 12, 15, 18, 21]) {
      const time = new Date(start);
      time.setUTCDate(start.getUTCDate() + day);
      time.setUTCHours(hour);
      timeSeries.push({
        time: time.toISOString(),
        minScreenAirTemp: 7 + day + hour / 12,
        maxScreenAirTemp: 9 + day + hour / 12,
        probOfPrecipitation: hour === 18 ? 65 : 15,
        windGustSpeed10m: 24,
        significantWeatherCode: hour === 18 ? 12 : 7
      });
    }
  }
  const result = normalizeMetOfficeForecast({
    features: [{ properties: { location: { name: "London" }, timeSeries } }]
  }, new Date("2026-10-20T08:00:00Z"));
  assert.equal(result.source, "Met Office Weather DataHub");
  assert.equal(result.scenarios.length, 7);
  assert.equal(result.scenarios[0].hourly.length, 6);
  assert.equal(result.scenarios[0].rain, 65);
  assert.ok(result.scenarios[0].min >= 7);
  assert.ok(result.scenarios[0].max >= 9);
  assert.ok(result.scenarios[0].hourly.every(slot => slot[1] > 0));
  assert.equal(result.scenarios[0].label, "Pioggia probabile");

  const app = fs.readFileSync("dist/meteo-dress/app.js", "utf8");
  const html = fs.readFileSync("dist/meteo-dress/index.html", "utf8");
  const worker = fs.readFileSync("worker/index.mjs", "utf8");
  const config = fs.readFileSync("wrangler.jsonc", "utf8");
  assert.match(app, /fetch\("\/api\/meteo-dress-weather(?:\?v=\d+)?"/);
  assert.match(app, /cache: "no-store"/);
  assert.match(app, /Promise\.all\(\[catalogReady, weatherReady\]\)/);
  assert.doesNotMatch(app, /const scenarios = \[/);
  assert.match(worker, /handleMeteoDressWeather/);
  assert.match(config, /\/api\/meteo-dress-weather/);
  assert.match(html, /Powered by Met Office data/);
  assert.doesNotMatch(html, /Scenario dimostrativo/);
  const italianHomepage = fs.readFileSync("dist/it/index.html", "utf8");
  const italianApp = fs.readFileSync("dist/it/app.js", "utf8");
  assert.match(italianHomepage, /class="meteo-dress-banner/);
  assert.match(italianHomepage, /href="\/meteo-dress\/"[^>]*data-track="app-menu:Meteo Dress"/);
  assert.match(italianHomepage, /11 strumenti gratuiti/i);
  assert.match(italianApp, /meteo-dress:home-banner/);
});


test("Meteo Dress exposes the standard Italian portal navigation", () => {
  const html = fs.readFileSync("dist/meteo-dress/index.html", "utf8");
  const css = fs.readFileSync("dist/meteo-dress/styles.css", "utf8");
  assert.match(html, /class="portal-nav"/);
  assert.match(html, /class="portal-desktop-menu"/);
  assert.match(html, /href="\/it\/"/);
  assert.match(html, /aria-label="Homepage London Advanced"/);
  assert.match(html, /href="\/meteo-dress\/"[^>]*aria-current="page"/);
  assert.match(html, /class="portal-mobile-actions"/);
  assert.match(css, /\.portal-nav/);
  assert.match(css, /@media\s*\(max-width:\s*1120px\)/);

  const homepage = fs.readFileSync("dist/it/index.html", "utf8");
  const homepageTools = homepage.match(/<div class="nav-menu-panel tools-menu-panel">([\s\S]*?)<\/div>/)?.[1];
  const desktopTools = html.match(/<div class="portal-dropdown-panel portal-tools-panel">([\s\S]*?)<\/div>/)?.[1];
  const mobileTools = html.match(/<strong>Strumenti<\/strong>([\s\S]*?)<strong>Esplora<\/strong>/)?.[1];
  const routesIn = (panel) => [...panel.matchAll(/href="([^"]+)"/g)].map(([, route]) => route);

  assert.ok(homepageTools && desktopTools && mobileTools);
  const expectedRoutes = routesIn(homepageTools);
  for (const panel of [desktopTools, mobileTools]) {
    assert.deepEqual(routesIn(panel), expectedRoutes);
    assert.match(panel, /href="\/meteo-dress\/" aria-current="page"/);
  }
});


test("the deployed Italian homepage uses the restrained Meteo Dress palette", () => {
  const css = fs.readFileSync("dist/styles.css", "utf8");
  assert.match(css, /\.meteo-dress-banner\{[^}]*background:var\(--cream\)/);
  assert.match(css, /\.meteo-dress-banner\{[^}]*border:1px solid var\(--gold\)/);
  assert.doesNotMatch(css, /#d8ff57/);
});
