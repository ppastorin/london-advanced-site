import {cp, mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {writeDemoData} from "../prototypes/premium-access/demo-data.mjs";
import {launchHomepage} from "../prototypes/premium-access/launch-homepage.mjs";
import {gzipSync} from "node:zlib";
import {adaptMood, adaptNavigator, adaptNavigatorPage} from "../prototypes/premium-access/mood-integration.mjs";

const [requested, moodCheckout, placesSnapshot, hostManifest] = process.argv.slice(2);
if (!requested || !moodCheckout || !placesSnapshot) {
  throw new Error("Provide a separate output directory, the Mood checkout and its public places snapshot.");
}
const output = path.resolve(requested);
const dist = path.resolve("dist");
if (output === dist || output.startsWith(dist + path.sep) || dist.startsWith(output + path.sep)) {
  throw new Error("The sandbox output must be separate from production dist.");
}

const restricted = {
  "bookshops": "Bookshops", "charity-shops": "Charity Shops", "markets": "Markets Calendar",
  "day-trips": "Day Trips", "home/smart-navigation": "Smart Navigator", "home/london-by-mood": "London by Mood"
};
const free = {
  "loo": "Loo Finder", "home/london-dashboard": "Dashboard", "home/escape-the-crowds": "Escape the Crowds",
  "home/travel-fare-calculator": "Travel Fare Calculator"
};
const routes = {...restricted, ...free};
const production = "https://www.londonadvanced.com";
const prototype = "prototypes/premium-access";
const manifest = hostManifest ? JSON.parse(await readFile(hostManifest, "utf8")) : null;
const billingEnabled = manifest?.d1 === "DB";

const dialog = `<dialog id="premium-dialog" aria-labelledby="premium-title">
  <div class="premium-dialog-header"><h2 id="premium-title"></h2><button id="premium-close" class="button" type="button" autofocus>Close</button></div>
  <form id="premium-prices">
    <p id="premium-reason"></p>
    ${billingEnabled ? `<ul class="premium-plans-list">
      <li class="premium-plan"><span><strong>Explorer Pass</strong><b>£9.99</b><small>30 days · one-time payment</small></span></li>
      <li class="premium-plan"><span><strong>Explorer Annual</strong><b>£39.99</b><small>One year · one-time payment</small></span></li>
    </ul>
    <a class="button primary" href="/membership/">Continue to membership</a>` : `    <fieldset><legend>Both plans unlock all full tools</legend>
      <label class="premium-plan"><input type="radio" name="plan" value="pass" checked><span><strong>Explorer Pass</strong><b>£9.99</b><small>30 days · one-time payment</small></span></label>
      <label class="premium-plan"><input type="radio" name="plan" value="annual"><span><strong>Explorer Annual</strong><b>£39.99</b><small>One year · one-time payment</small></span></label>
    </fieldset>
    <p class="premium-note">Prototype only. No payment or card details.</p>
    <button class="button primary" type="submit">Simulate upgrade</button>`}
  </form>
  <section id="premium-account" hidden>
    <p><strong></strong> · Full tools active</p>
    <p data-billing-date></p><p data-billing-note></p>
    <p class="premium-note">Simulated account and billing details.</p>
  </section>
</dialog>`;

function customerNavigation() {
  return `<header class="explorer-nav"><a class="explorer-brand" href="/tools/"><img src="/assets/london-advanced-logo.svg" alt="" width="32" height="32"> London Advanced</a>
  <nav aria-label="Explorer navigation"><a href="/">Home</a><a href="/tools/">Explore tools</a><a href="/membership/">Premium</a><a href="/account/" data-la-account>Log in</a></nav></header>`;
}

const toolDescriptions = {
  bookshops: "Find independent and specialist bookshops near you.",
  "charity-shops": "Plan a second-hand shopping trip.",
  markets: "Find markets by date and neighbourhood.",
  "day-trips": "Discover places to visit outside London by public transport.",
  "home/smart-navigation": "Find interesting stops along a London walk.",
  "home/london-by-mood": "Find places to suit how you feel.",
  loo: "Find a public toilet nearby.",
  "home/london-dashboard": "Check practical information for your day in London.",
  "home/escape-the-crowds": "Find a quieter place to visit.",
  "home/travel-fare-calculator": "Estimate the cost of a journey across London."
};

function portalPage() {
  const cards = items => Object.entries(items).map(([route, name]) => `<li><a href="/${route}/">
    <strong>${name}</strong><span>${toolDescriptions[route]}</span><span class="explorer-card-arrow" aria-hidden="true">↗</span>
  </a></li>`).join("");
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Explore London · London Advanced</title>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/premium-access/access.css"><link rel="stylesheet" href="/premium-access/billing.css"></head>
<body class="explorer-page" data-premium-preview data-billing-enabled><main class="explorer-shell">
${toolbar("", true)}
<section class="explorer-hero">
  <div class="explorer-hero-copy"><h1>Go further in London.</h1>
  <p>Find independent bookshops, browse local markets and plan walks and day trips. Start with a free tool or use an Explorer pass to unlock the full collection.</p>
  <a class="explorer-action" href="#explore-tools">Explore the tools</a></div>
  <figure><img src="/premium-access/explorer-bookshop.webp" alt="Word on the Water book barge on Regent’s Canal" width="1200" height="801">
  <figcaption>Word on the Water, Regent’s Canal</figcaption></figure>
</section>
<section id="explore-tools" class="explorer-catalogue" aria-labelledby="explorer-tools-heading">
<h2 id="explorer-tools-heading">Free to try · Full access with Premium</h2>
<p>Try a limited preview. A Premium pass unlocks all features in these six tools.</p>
<ul class="explorer-cards">${cards(restricted)}</ul>
</section>
<section class="explorer-catalogue" aria-labelledby="free-tools-heading">
<h2 id="free-tools-heading">Always free</h2>
<p>Use all features without an account or membership.</p>
<ul class="explorer-cards">${cards(free)}</ul>
</section>
</main></body></html>`;
}

function customerPage(html) {
  return html.replace("<!-- customer navigation -->", customerNavigation());
}

function toolbar(current, portal = false) {
  const group = (items, label) => `<div class="premium-tool-group"><span>${label}</span>${Object.entries(items).map(([route, name]) =>
    `<a href="/${route}/"${route === current ? ' aria-current="page"' : ''}>${name}</a>`).join("")}</div>`;
  return `<aside id="premium-preview" aria-label="Premium access sandbox">
    ${billingEnabled ? '<a href="/tools/" class="explorer-brand"><img src="/assets/london-advanced-logo.svg" alt="" width="32" height="32"> London Advanced</a>' : '<strong>Premium sandbox</strong>'}
    <div class="premium-preview-controls">
      ${billingEnabled ? (portal ? '' : '<a class="button" href="/tools/">All tools</a>') + '<a class="button" id="premium-sign-in" href="/account/">Sign in / Create account</a><form id="premium-sign-out" data-sandbox-signout method="post" hidden><button class="button" type="submit">Sign out</button></form>' : ''}
      <label for="premium-scenario">Preview as</label>
      <select id="premium-scenario"><option value="free">Free</option><option value="premium">Premium</option><option value="expired">Expired</option></select>
      <span id="premium-status" role="status"></span>
      <button class="button" id="premium-entry" type="button" aria-haspopup="dialog">See premium plans</button>
    </div>
    ${portal ? "" : `<details class="premium-tool-picker"${current ? "" : " open"}><summary>Sandbox tools</summary><nav class="premium-preview-links" aria-label="Sandbox tools">
      ${group(restricted, "Demo and Premium")}${group(free, "Always free")}
    </nav></details>`}
    ${Object.hasOwn(free, current) ? '<button class="premium-gate" type="button" data-premium-cross-sell aria-haspopup="dialog">Unlock the other tools with London Advanced Premium</button>' : ""}
  </aside>${dialog}<script src="/premium-access/samples.js"></script><script src="/premium-access/access.js"></script>${billingEnabled ? '<script src="/premium-access/billing-signout.js" defer></script>' : ''}`;
}

function sandboxPage(html, route) {
  return html
    .replace(/<(?:link|meta)\b[^>]*(?:rel="(?:canonical|alternate)"|name="robots")[^>]*>/g, "")
    .replace(/<script\b[^>]*src="\/(?:analytics|search)\.js(?:\?[^"]*)?"[^>]*><\/script>/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/\b(href|action)="\/(?!\/)([^"]*)"/g, (full, attr, asset) => {
      if (/\.(css|svg|m?js)(?:\?|$)/.test(asset)) return full;
      if (Object.hasOwn(routes, asset.replace(/\/$/, "")) || asset.startsWith("apps/")) return full;
      return `${attr}="${production}/${asset}"`;
    })
    .replace("<title>", '<meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/premium-access/access.css"><title>Sandbox · ')
    .replace("<body", "<body data-premium-preview" + (billingEnabled ? " data-billing-enabled" : ""))
    .replace(/<header\b[^>]*class="site-nav[^"]*"[^>]*>[\s\S]*?<\/header>/, header => billingEnabled ? "" : header)
    .replace(/<main\b[^>]*>/, main => main + toolbar(route))
    .replaceAll("All researched bookshops", "Matching bookshops")
    .replace(/<section data-markets-fallback>[\s\S]*?<\/section>/, '<section data-markets-fallback hidden></section>');
}

await mkdir(output, {recursive: true});
const assets = [
  "styles.css", "tool-page.css", "tool-page.js", "journal.js", "search.css", "analytics.css", "support-cta.css",
  "editorial.css", "editorial.js", "content.js", "apps/fare-calculator/en", "apps/fare-calculator/fare-calculator-app.mjs",
  "apps/fare-calculator/fare-calculator.css", "apps/fare-calculator/fare-config.mjs", "apps/fare-calculator/fare-engine.mjs",
  "apps/fare-calculator/translations.mjs", "data/charity-shops.json", "data/loos.json",
  "charity-shops/charity-shops.js", "charity-shops/charity-shops.css", "charity-shops/charity-shops-mobile.css", "loo/loo.js", "loo/loo.css",
  "assets/favicon.svg", "assets/london-advanced-logo.svg", "data/bookshops.json", "data/markets.json", "data/day-trips",
  "bookshops/bookshops.js", "bookshops/bookshops.css", "bookshops/bookshops-extra.css",
  "markets/app.mjs", "markets/engine.mjs", "markets/copy.mjs", "markets/render.mjs", "markets/markets.css", "markets/images",
  "day-trips/app.mjs", "day-trips/engine.mjs", "day-trips/copy.mjs", "day-trips/icons.mjs", "day-trips/map.mjs", "day-trips/day-trips.css"
];
await Promise.all(assets.map(async asset => {
  await mkdir(path.join(output, path.dirname(asset)), {recursive: true});
  await cp(path.join(dist, asset), path.join(output, asset), {recursive: true});
}));
await mkdir(path.join(output, "premium-access"), {recursive: true});
await Promise.all(["access.css", "access.js", "samples.js"].map(file => cp(path.join(prototype, file), path.join(output, "premium-access", file))));
await cp(path.join(prototype, "data", "waterloo-st-pauls.json"), path.join(output, "premium-access", "waterloo-st-pauls.json"));
const moodPublic = path.join(moodCheckout, "public");
const moodPages = {"home/london-by-mood": "index.html", "home/smart-navigation": "smart-navigation/index.html"};
const moodAssets = ["styles.css", "ranking.js", "place-localization.js", "i18n.js", "favicon.svg",
  "smart-navigation/i18n.js", "smart-navigation/itinerary.js", "smart-navigation/styles.css", "smart-navigation/map-picking.css"];
await Promise.all(moodAssets.map(async file => {
  const target = path.join(output, "premium-mood", file);
  await mkdir(path.dirname(target), {recursive: true});
  await cp(path.join(moodPublic, file), target);
}));
const toolCode = [["app.js", adaptMood], ["smart-navigation/app.js", adaptNavigator]];
for (const [file, adapt] of toolCode) {
  const source = await readFile(path.join(moodPublic, file), "utf8");
  await writeFile(path.join(output, "premium-mood", file), adapt(source));
}
const moodStyles = path.join(output, "premium-mood", "styles.css");
await writeFile(moodStyles, (await readFile(moodStyles, "utf8")).replace("url('/london-map.jpg')", "url('/premium-mood/london-map.jpg')"));
await cp(path.join(dist, "assets", "london-map.jpg"), path.join(output, "premium-mood", "london-map.jpg"));
const snapshot = JSON.parse(await readFile(placesSnapshot, "utf8"));
if (!snapshot.ok || !Array.isArray(snapshot.places) || !snapshot.places.length) throw new Error("Invalid public places snapshot.");
await writeFile(path.join(output, "data", "premium-places.json"), JSON.stringify(snapshot));

for (const route of Object.keys(routes)) {
  const moodFile = moodPages[route];
  let html = moodFile
    ? (await readFile(path.join(moodPublic, moodFile), "utf8")).replace(/\b(href|src)="\/(?!\/)/g, '$1="/premium-mood/')
    : await readFile(path.join(dist, route, "index.html"), "utf8");
  if (route === "home/smart-navigation") html = adaptNavigatorPage(html);
  html = sandboxPage(html, route);
  await mkdir(path.join(output, route), {recursive: true});
  await writeFile(path.join(output, route, "index.html"), html);
  if (route === "bookshops") await writeFile(path.join(output, "index.html"), html);
}

if (billingEnabled) {
  await mkdir(path.join(output, "tools"), {recursive: true});
  const portal = portalPage();
  await writeFile(path.join(output, "tools/index.html"), portal);
  await writeFile(path.join(output, "index.html"), launchHomepage({restricted, free}));
  await cp(path.join(prototype, "homepage.css"), path.join(output, "premium-access", "homepage.css"));
  await sharp(path.join(dist, "assets/journal/crossness pump station/crossness pump station - 2.jpg")).resize({width:720}).webp({quality:76}).toFile(path.join(output, "premium-access/home-journal.webp"));
  await sharp(path.join(dist, "assets/journal/hanwell lock/hanwell lock - 8.jpg")).resize({width:720}).webp({quality:76}).toFile(path.join(output, "premium-access/home-walk.webp"));
  await sharp(path.join(dist, "assets/london-map.jpg")).resize({width:720}).webp({quality:76}).toFile(path.join(output, "premium-access/home-map.webp"));
  await writeDemoData(output, prototype);
  const calendarFile = path.join(output, "markets", "app.mjs");
  const calendar = await readFile(calendarFile, "utf8");
  await writeFile(calendarFile, calendar.replace(
    "premium.sample(selected,'markets',1)",
    "[...new Set(selected.map(item=>item.date))].flatMap(date=>premium.sample(selected.filter(item=>item.date===date),'markets',1))"));
  await mkdir(path.join(output, "admin/support"), {recursive:true});
  await cp(path.join(prototype, "billing/support.html"), path.join(output, "admin/support/index.html"));
  await sharp(path.join(dist, "assets/journal/18-bookshops-03.webp")).resize({width:1200})
    .webp({quality:82}).toFile(path.join(output, "premium-access/explorer-bookshop.webp"));
  for (const [route, page] of [["membership", "index"], ["account", "account"]]) {
    await mkdir(path.join(output, route), {recursive: true});
    const html = await readFile(path.join(prototype, "billing", page + ".html"), "utf8");
    await writeFile(path.join(output, route, "index.html"), customerPage(html));
  }
  await mkdir(path.join(output, "admin", "test"), {recursive: true});
  await cp(path.join(prototype, "billing/admin.html"), path.join(output, "admin/index.html"));
  await cp(path.join(prototype, "billing/test.html"), path.join(output, "admin/test/index.html"));
  for (const file of ["billing.css", "billing.js", "billing-admin.js", "billing-test.js", "billing-account.js", "billing-signout.js"]) {
    await cp(path.join(prototype, "billing", file), path.join(output, "premium-access", file));
  }
}
if (hostManifest) {
  if (!manifest.project_id || manifest.static) throw new Error("Expected a Worker hosting manifest.");
  const types = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml"
  };
  const packed = {};
  for (const file of await readdir(output, {recursive: true, withFileTypes: true})) {
    if (!file.isFile()) continue;
    const filePath = path.join(file.parentPath, file.name);
    const relative = path.relative(output, filePath);
    if (relative.startsWith("server/") || relative.startsWith(".openai/")) continue;
    const route = "/" + relative.replace(/(^|\/)index\.html$/, "$1");
    const type = types[path.extname(filePath)];
    if (!type) throw new Error(`Unknown sandbox asset type: ${filePath}`);
    packed[route] = [type, gzipSync(await readFile(filePath)).toString("base64")];
  }
  const handler = await readFile(path.join(prototype, "preview-worker.mjs"), "utf8");
  const billing = billingEnabled ? (await Promise.all(["worker.mjs", "account-worker.mjs"].map(file =>
    readFile(path.join(prototype, "billing", file), "utf8")))).join("\n") : "";
  await mkdir(path.join(output, ".openai"), {recursive: true});
  await mkdir(path.join(output, "server"), {recursive: true});
  await cp(hostManifest, path.join(output, ".openai", "hosting.json"));
  await writeFile(path.join(output, "server", "index.js"), `const ASSETS = ${JSON.stringify(packed)};\n${billing}\n${handler}`);
}
console.log(`Built premium sandbox at ${output}`);
