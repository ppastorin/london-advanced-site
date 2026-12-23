import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const projectRoot = process.cwd();
const distRoot = path.join(projectRoot, "dist");
const failures = [];

function fail(message) {
  failures.push(message);
}

function requireFile(relativePath) {
  const absolutePath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
    fail(`Missing required file: ${relativePath}`);
    return "";
  }
  return fs.readFileSync(absolutePath, "utf8");
}

function requireExistingFile(relativePath) {
  const absolutePath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
    fail(`Missing required file: ${relativePath}`);
    return false;
  }
  return true;
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(entryPath) : [entryPath];
  });
}

const requiredAssets = [
  "dist/markets/index.html",
  "dist/it/strumenti/mercati/index.html",
  "dist/data/markets.json",
  "dist/markets/app.mjs",
  "dist/markets/engine.mjs",
  "dist/markets/markets.css",
  "dist/index.html",
  "dist/styles.css",
  "dist/app.js",
  "dist/content.js",
  "dist/data/events.json",
  "dist/data/search-index.en.json",
  "dist/data/search-index.it.json",
  "dist/search/index.html",
  "dist/it/cerca/index.html",
  "dist/search.js",
  "dist/search.css",
  "dist/events/index.html",
  "dist/events/events.js",
  "dist/about/index.html",
  "dist/methodology/index.html",
  "dist/journal/index.html",
  "dist/journal/feed.xml",
  "dist/it/journal/index.html",
  "dist/journal.css",
  "dist/journal.js",
  "dist/itineraries/index.html",
  "dist/it/itinerari/index.html",
  "dist/itineraries.css",
  "dist/itineraries.js",
  "dist/studio/index.html",
  "dist/studio/config.yml",
  "dist/studio/preview.js",
  "dist/studio/preview.css",
  "dist/studio/media/index.html",
  "dist/studio/media/media.css",
  "dist/studio/media/media.js",
  "dist/it/index.html",
  "dist/it/chi-sono/index.html",
  "dist/it/metodologia/index.html",
  "dist/it/eventi/index.html",
  "dist/it/content.js",
  "dist/it/app.js",
  "dist/it/tool-page.js",
  "dist/it/eventi/events.js",
  "dist/newsletter/index.html",
  "dist/wtm/index.html",
  "dist/wtm/demo/index.html",
  "dist/wtm/operator/index.html",
  "dist/wtm/operator/demo/index.html",
  "dist/wtm.css",
  "dist/wtm.js",
  "dist/wtm-demo.css",
  "dist/wtm-demo.js",
  "dist/wtm-operator.js",
  "dist/wtm-operator-demo.js",
  "dist/newsletter/thanks/index.html",
  "dist/thank-you/index.html",
  "dist/editorial.css",
  "dist/editorial.js",
  "dist/tool-page.css",
  "dist/tool-page.js",
  "dist/_headers",
  "dist/_redirects",
  "dist/404.html",
  "dist/robots.txt",
  "dist/sitemap.xml",
  "dist/assets/guide-cover.jpg",
  "dist/assets/london-map.jpg",
  "dist/assets/favicon.svg",
  "dist/assets/london-advanced-logo.svg",
  "dist/apps/fare-calculator/en/index.html",
  "dist/apps/fare-calculator/it/index.html",
  "dist/apps/fare-calculator/fare-config.mjs",
  "dist/apps/fare-calculator/fare-engine.mjs",
  "dist/apps/fare-calculator/translations.mjs",
  "dist/apps/fare-calculator/fare-calculator-app.mjs",
  "dist/apps/fare-calculator/fare-calculator.css",
  "dist/charity-shops/index.html",
  "dist/charity-shops/charity-shops.css",
  "dist/charity-shops/charity-shops-mobile.css",
  "dist/charity-shops/charity-shops.js",
  "dist/it/charity-shops/index.html",
  "dist/it/strumenti/negozi-di-beneficenza/index.html",
  "dist/data/charity-shops.json",
  "dist/bookshops/index.html",
  "dist/bookshops/bookshops.css",
  "dist/bookshops/bookshops-extra.css",
  "dist/bookshops/bookshops.js",
  "dist/it/bookshops/index.html",
  "dist/it/strumenti/librerie/index.html",
  "dist/data/bookshops.json",
  "dist/calendars/index.html",
  "dist/calendars/calendars.css",
  "dist/photos/index.html",
  "dist/it/fotografie/index.html",
  "dist/photos/photos.css",
  "dist/assets/calendars/calendar-overview.jpg",
  "dist/assets/calendars/calendar-january.jpg",
  "dist/assets/calendars/calendar-february-square.jpg"
];
requiredAssets.forEach(requireFile);

const journalContentRoot = path.join(projectRoot, "content", "journal");
for (const filename of fs.readdirSync(journalContentRoot).filter(name => name.endsWith(".json"))) {
  const relativeContentPath = path.join("content", "journal", filename);
  try {
    const article = JSON.parse(fs.readFileSync(path.join(journalContentRoot, filename), "utf8"));
    for (const image of article.images || []) {
      if (!image.src?.startsWith("/assets/journal/")) {
        fail(`${relativeContentPath} has an invalid Journal image path: ${image.src || "(missing)"}`);
        continue;
      }
      const sourcePath = image.src.replace(/^\//, "");
      const deployedPath = path.join("dist", sourcePath);
      requireExistingFile(sourcePath);
      requireExistingFile(deployedPath);
    }
  } catch (error) {
    fail(`${relativeContentPath} is invalid JSON: ${error.message}`);
  }
}

const itineraryContentRoot = path.join(projectRoot, "content", "itineraries");
for (const filename of fs.readdirSync(itineraryContentRoot).filter(name => name.endsWith(".json"))) {
  const relativeContentPath = path.join("content", "itineraries", filename);
  try {
    const itinerary = JSON.parse(fs.readFileSync(path.join(itineraryContentRoot, filename), "utf8"));
    for (const image of [...(itinerary.images || []), ...(itinerary.map?.src ? [itinerary.map] : [])]) {
      if (!image.src?.startsWith("/assets/itineraries/")) {
        fail(`${relativeContentPath} has an invalid itinerary asset path: ${image.src || "(missing)"}`);
        continue;
      }
      const sourcePath = image.src.replace(/^\//, "");
      requireExistingFile(sourcePath);
      requireExistingFile(path.join("dist", sourcePath));
    }
  } catch (error) {
    fail(`${relativeContentPath} is invalid JSON: ${error.message}`);
  }
}

for (const locale of ["en", "it"]) {
  const searchText = requireFile(`dist/data/search-index.${locale}.json`);
  try {
    const search = JSON.parse(searchText);
    if (search.locale !== locale) fail(`The ${locale} search index has the wrong locale.`);
    if (!Array.isArray(search.records) || !search.records.length) fail(`The ${locale} search index is empty.`);
    for (const type of ["tool", "article"]) {
      if (!search.records.some(record => record.type === type)) fail(`The ${locale} search index has no ${type} records.`);
    }
    if (search.records.some(record => !record.id || !record.title || !record.url || !record.summary)) {
      fail(`The ${locale} search index contains an incomplete record.`);
    }
  } catch (error) {
    fail(`The ${locale} search index is invalid JSON: ${error.message}`);
  }
}

const wranglerText = requireFile("wrangler.jsonc");
try {
  const wrangler = JSON.parse(wranglerText);
  if (wrangler.main !== "./worker/entry.mjs") fail('wrangler.jsonc must use "./worker/entry.mjs" as its Worker entrypoint.');
  const workerEntry = requireFile("worker/entry.mjs");
  if (!workerEntry.includes("export { default } from './index.mjs'") || !workerEntry.includes("export { DepartureDeskTransport } from './departure-desk/durable-transport.mjs'")) fail("The Worker entrypoint must preserve the main handler and export the Departure Desk coordinator.");
  if (!wrangler.durable_objects?.bindings?.some(b => b.name === "LA_DD_TRANSPORT" && b.class_name === "DepartureDeskTransport") || !wrangler.migrations?.some(m => m.new_sqlite_classes?.includes("DepartureDeskTransport"))) fail("The Departure Desk SQLite coordinator binding and migration are required.");
  if (wrangler.assets?.directory !== "./dist") fail('wrangler.jsonc must set assets.directory to "./dist".');
  if (wrangler.assets?.binding !== "ASSETS") fail('wrangler.jsonc must expose the static assets as the "ASSETS" binding.');
  if (!wrangler.assets?.run_worker_first?.includes("/api/contact")) fail("The contact endpoint must run through the Worker.");
  if (!wrangler.assets?.run_worker_first?.includes("/api/subscribe")) fail("The newsletter endpoint must run through the Worker.");
  if (!wrangler.assets?.run_worker_first?.includes("/api/search-locations")) fail("The live location search endpoint must run through the Worker.");
  if (wrangler.keep_vars !== true) fail("wrangler.jsonc must preserve dashboard variables and secrets during deployment.");
  if (wrangler.assets?.not_found_handling !== "404-page") fail('wrangler.jsonc must use not_found_handling "404-page".');
  const contactEmail = wrangler.send_email?.find((binding) => binding.name === "CONTACT_EMAIL");
  if (!contactEmail) fail("wrangler.jsonc must expose the CONTACT_EMAIL binding.");
  if (contactEmail?.destination_address || contactEmail?.allowed_destination_addresses) {
    fail("Contact destinations must be stored as Worker secrets, not committed in wrangler.jsonc.");
  }
} catch (error) {
  fail(`wrangler.jsonc is not valid JSON: ${error.message}`);
}

const expectedTools = new Map([
  ["world-cuisines", { href: "/world-cuisines/", embedUrl: "/world-cuisines/", indexable: false }],
  ["departure-desk", { href: "/departure-desk/", embedUrl: "/departure-desk/", indexable: false }],
  ["day-trips", { href: "/day-trips/", embedUrl: "/day-trips/", indexable: false }],
  ["markets", { href: "/markets/", embedUrl: "/markets/" }],
  ["london-dashboard", {
    href: "/home/london-dashboard/",
    embedUrl: "https://london-now.ppastorin.workers.dev/"
  }],
  ["escape-the-crowds", {
    href: "/home/escape-the-crowds/",
    embedUrl: "https://london-advanced-crowd-pressure.ppastorin.workers.dev/"
  }],
  ["travel-fare-calculator", {
    href: "/home/travel-fare-calculator/",
    embedUrl: "/apps/fare-calculator/en/"
  }],
  ["smart-navigation", {
    href: "/home/smart-navigation/",
    embedUrl: "https://london-by-mood.ppastorin.workers.dev/smart-navigation/"
  }],
  ["london-by-mood", {
    href: "/home/london-by-mood/",
    embedUrl: "https://london-by-mood.ppastorin.workers.dev/"
  }]
,
  ["loo-finder", { href: "/loo/", embedUrl: "/loo/" }],
  ["charity-shops", { href: "/charity-shops/", embedUrl: "/charity-shops/" }],
  ["bookshops", { href: "/bookshops/", embedUrl: "/bookshops/" }]
]);

const nativeTools = new Set(["loo-finder", "charity-shops", "bookshops", "markets", "day-trips", "world-cuisines", "departure-desk"]);

const homepageHtml = requireFile("dist/index.html");
const italianHomepageHtml = requireFile("dist/it/index.html");
const contentText = requireFile("dist/content.js");
const italianContentText = requireFile("dist/it/content.js");
const appText = requireFile("dist/app.js");
const stylesText = requireFile("dist/styles.css");
const prerenderText = requireFile("scripts/prerender.mjs");

for (const [label, html] of [["English homepage", homepageHtml], ["Italian homepage", italianHomepageHtml]]) {
  if (!html.includes('src="/assets/london-map.jpg"')) fail(`${label} must use the root-relative London map asset.`);
  if (!html.includes('src="/assets/guide-cover.jpg"')) fail(`${label} must use the root-relative guide cover asset.`);
  if (html.includes('src="assets/london-map.jpg"') || html.includes('src="assets/guide-cover.jpg"')) {
    fail(`${label} must not use route-relative homepage images.`);
  }
}

if (!homepageHtml.includes('<main id="top">') || homepageHtml.includes('<div id="site"></div>')) {
  fail("The homepage must contain pre-rendered content instead of an empty JavaScript shell.");
}
if (!homepageHtml.includes('class="event-card"') || !homepageHtml.includes('data-events-feed')) {
  fail("The homepage must contain pre-rendered current event cards.");
}
for (const schemaType of ["WebSite", "Organization", "Person"]) {
  if (!homepageHtml.includes(`"@type": "${schemaType}"`)) fail(`Homepage JSON-LD is missing ${schemaType}.`);
}
if (!homepageHtml.includes('<meta property="og:site_name" content="London Advanced">')) {
  fail("The homepage is missing og:site_name.");
}
if (!homepageHtml.includes('<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">')) {
  fail("The homepage is missing its favicon link.");
}
if (!homepageHtml.includes("https://www.londonadvanced.com/assets/london-advanced-logo.svg")) {
  fail("Homepage Organization data is missing the canonical logo URL.");
}
if (!appText.includes("if (!site.innerHTML.trim())")) {
  fail("dist/app.js must preserve the pre-rendered homepage during hydration.");
}
if (!prerenderText.includes("renderHomepage") || !prerenderText.includes("renderEventsPage")) {
  fail("scripts/prerender.mjs must render both the homepage and events page.");
}
if (!appText.includes('id="events"') || !appText.includes('fetch("/data/events.json"') || !appText.includes('href="/events/"')) {
  fail("The homepage event component or its JSON feed request is missing.");
}
if (!stylesText.includes(".events-section") || !stylesText.includes(".event-card")) {
  fail("The homepage event component styles are missing.");
}
const sandbox = { window: {} };
try {
  vm.runInNewContext(contentText, sandbox, { filename: "dist/content.js" });
  const data = sandbox.window.LONDON_ADVANCED;
  if (!data) {
    fail("dist/content.js did not create window.LONDON_ADVANCED.");
  } else {
    if (data.links?.home !== "/") fail('The portal home link must be relative: "/".');
    if (!Array.isArray(data.apps) || data.apps.length !== expectedTools.size) {
      fail(`Expected ${expectedTools.size} tools in dist/content.js.`);
    } else {
      for (const tool of data.apps) {
        const expected = expectedTools.get(tool.id);
        if (!expected) {
          fail(`Unexpected tool id: ${tool.id}`);
          continue;
        }
        if (tool.href !== expected.href) fail(`${tool.id} has an incorrect internal route: ${tool.href}`);
        if (tool.embedUrl !== expected.embedUrl) fail(`${tool.id} has an incorrect embed URL: ${tool.embedUrl}`);
        if (tool.embedUrl.includes("/dev")) fail(`${tool.id} uses an Apps Script /dev URL; production must use /exec.`);

        const routeFile = path.join(distRoot, tool.href.replace(/^\//, ""), "index.html");
        if (!fs.existsSync(routeFile)) {
          fail(`Missing route page for ${tool.id}: ${path.relative(projectRoot, routeFile)}`);
          continue;
        }
        const routeHtml = fs.readFileSync(routeFile, "utf8");
        if (!nativeTools.has(tool.id) && !routeHtml.includes(`data-tool-id="${tool.id}"`)) fail(`${tool.href} has the wrong data-tool-id.`);
        if (nativeTools.has(tool.id) && !routeHtml.includes('<html lang="en-GB">')) fail(`${tool.href} must declare en-GB.`);
        if (!routeHtml.includes(`<link rel="canonical" href="https://www.londonadvanced.com${tool.href}">`)) {
          fail(`${tool.href} is missing its canonical URL.`);
        }
      }
    }
  }
} catch (error) {
  fail(`dist/content.js could not be evaluated: ${error.message}`);
}

const italianSandbox = { window: {} };
try {
  vm.runInNewContext(italianContentText, italianSandbox, { filename: "dist/it/content.js" });
  const fareTool = italianSandbox.window.LONDON_ADVANCED?.apps?.find(tool => tool.id === "travel-fare-calculator");
  if (!fareTool) {
    fail("The Italian tool configuration is missing the fare calculator.");
  } else if (fareTool.embedUrl !== "/apps/fare-calculator/it/") {
    fail(`The Italian fare calculator has an incorrect embed URL: ${fareTool.embedUrl}`);
  }
  const navigationTool = italianSandbox.window.LONDON_ADVANCED?.apps?.find(tool => tool.id === "smart-navigation");
  if (!navigationTool) {
    fail("The Italian tool configuration is missing Smart Navigation.");
  } else if (navigationTool.embedUrl !== "https://london-by-mood.ppastorin.workers.dev/smart-navigation/?lang=it") {
    fail(`Italian Smart Navigation has an incorrect embed URL: ${navigationTool.embedUrl}`);
  }
} catch (error) {
  fail(`dist/it/content.js could not be evaluated: ${error.message}`);
}

const textExtensions = new Set([".html", ".js", ".css", ".json", ".xml", ".txt"]);
const textFiles = walk(distRoot).filter(file => textExtensions.has(path.extname(file)) || ["_headers", "_redirects"].includes(path.basename(file)));
const navigableText = textFiles
  .filter(file => path.basename(file) !== "_headers")
  .map(file => fs.readFileSync(file, "utf8"))
  .join("\n");

if (/sites\.google\.com/i.test(navigableText)) fail("A navigable Google Sites URL remains under dist/.");
if (/AKfycby3upcYSg-jR3idu9_aUbeT_ooAPLF5D-5fjxDbrERvULyLUsp1mxPGzEa9GyByX6WjPg/i.test(navigableText)) {
  fail("The retired Apps Script fare calculator remains under dist/.");
}
if (/script\.google\.com\/macros\/s\/[^\s\"']+\/dev(?:[\s\"'?]|$)/i.test(navigableText)) {
  fail("An Apps Script /dev URL remains under dist/.");
}

for (const forbiddenName of ["wrangler.jsonc", "README.md", "INSTALL.md", "package.json"] ) {
  if (walk(distRoot).some(file => path.basename(file) === forbiddenName)) fail(`Sensitive/control file must not be published in dist/: ${forbiddenName}`);
}

const headers = requireFile("dist/_headers");
if (!headers.includes("/data/events.json") || !headers.includes("max-age=300")) {
  fail("dist/_headers must give the events feed a five-minute cache policy.");
}
for (const requiredFrameHost of [
  "london-now.ppastorin.workers.dev",
  "london-advanced-crowd-pressure.ppastorin.workers.dev",
  "london-by-mood.ppastorin.workers.dev"
]) {
  if (!headers.includes(requiredFrameHost)) fail(`dist/_headers does not allow iframe host: ${requiredFrameHost}`);
}

const sitemap = requireFile("dist/sitemap.xml");
if (!sitemap.includes("https://www.londonadvanced.com/events/")) fail("Sitemap is missing /events/.");
if (!sitemap.includes("https://www.londonadvanced.com/about/")) fail("Sitemap is missing /about/.");
if (!sitemap.includes("https://www.londonadvanced.com/methodology/")) fail("Sitemap is missing /methodology/.");
if (!sitemap.includes("https://www.londonadvanced.com/newsletter/")) fail("Sitemap is missing /newsletter/.");
if (!sitemap.includes("https://www.londonadvanced.com/wtm/")) fail("Sitemap is missing /wtm/.");
if (!sitemap.includes("https://www.londonadvanced.com/wtm/operator/")) fail("Sitemap is missing /wtm/operator/.");
for (const { href, indexable = true } of expectedTools.values()) {
  if (indexable && !sitemap.includes(`https://www.londonadvanced.com${href}`)) fail(`Sitemap is missing ${href}`);
}

const italianRoutes = [
  "/it/", "/it/chi-sono/", "/it/metodologia/", "/it/eventi/",
  "/it/strumenti/dashboard-londra/", "/it/strumenti/evita-la-folla/",
  "/it/strumenti/calcolatore-tariffe-trasporti/",
  "/it/strumenti/navigazione-intelligente/", "/it/strumenti/londra-per-umore/",
  "/it/strumenti/trova-un-bagno/"
];
for (const route of italianRoutes) {
  if (!sitemap.includes(`https://www.londonadvanced.com${route}`)) fail(`Sitemap is missing ${route}`);
  const file = route === "/it/"
    ? path.join(distRoot, "it/index.html")
    : path.join(distRoot, route.replace(/^\//, ""), "index.html");
  if (!fs.existsSync(file)) { fail(`Missing Italian route ${route}`); continue; }
  const html = fs.readFileSync(file, "utf8");
  if (!html.includes('<html lang="it-IT">')) fail(`${route} must declare it-IT.`);
  if (!html.includes('hreflang="en-GB"') || !html.includes('hreflang="it-IT"') || !html.includes('hreflang="x-default"')) {
    fail(`${route} is missing paired hreflang links.`);
  }
  if (!html.includes(`<link rel="canonical" href="https://www.londonadvanced.com${route}">`)) {
    fail(`${route} has the wrong canonical URL.`);
  }
  if (html.includes('class="site-nav"')) {
    for (const label of [">Contatti<", ">Il Progetto<", ">Social<"]) {
      if (!html.includes(label)) fail(`${route} is missing the Italian navigation label ${label}.`);
    }
  }
}

const eventsHtml = requireFile("dist/events/index.html");
const eventsScript = requireFile("dist/events/events.js");
if (!eventsHtml.includes('<link rel="canonical" href="https://www.londonadvanced.com/events/">')) {
  fail("The full events page is missing its canonical URL.");
}
if (!eventsHtml.includes('data-events-list') || !eventsHtml.includes('/events/events.js')) {
  fail("The full events page shell or script reference is missing.");
}
if (!eventsHtml.includes('class="events-list-card"') || eventsHtml.includes("Loading current events")) {
  fail("The full events page must contain pre-rendered event cards and a static count.");
}
if (!eventsHtml.includes('<meta property="og:site_name" content="London Advanced">') ||
    !eventsHtml.includes('<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">')) {
  fail("The events page is missing site identity metadata.");
}
for (const marker of [
  '<title>Unusual London Events This Week | London Advanced</title>',
  '<h1>Unusual London events,<br><em>this week.</em></h1>',
  'things to do in London this week and weekend',
  'checked against the official organiser',
  '"@type": "CollectionPage"',
  '"@type": "BreadcrumbList"',
  '"@type": "ItemList"',
  '"@type": "Event"',
  '"@type": "PostalAddress"',
  '"eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode"',
  '"eventStatus": "https://schema.org/EventScheduled"'
]) {
  if (!eventsHtml.includes(marker)) fail(`The events page search targeting or structured data is missing ${marker}.`);
}
const eventSchemaCount = (eventsHtml.match(/"@type": "Event"/g) || []).length;
const renderedEventCount = (eventsHtml.match(/class="events-list-card"/g) || []).length;
if (eventSchemaCount !== renderedEventCount) {
  fail(`The events page has ${renderedEventCount} rendered events but ${eventSchemaCount} Event schema entities.`);
}
if (!eventsScript.includes('fetch("/data/events.json"') || !eventsScript.includes('schema_version !== "1.1"')) {
  fail("The full events page does not use the version 1.1 events feed.");
}
try {
  new vm.Script(eventsScript, { filename: "dist/events/events.js" });
} catch (error) {
  fail(`dist/events/events.js has invalid JavaScript: ${error.message}`);
}

for (const [toolId, { href }] of expectedTools) {
  if (nativeTools.has(toolId)) continue;
  const toolHtml = requireFile(path.join("dist", href.replace(/^\//, ""), "index.html"));
  for (const marker of [
    '<html lang="en-GB">',
    'class="tool-shell enriched-tool-page"',
    'class="about-trigger"',
    'class="about-panel"',
    'class="panel-close"',
    'class="step-grid"',
    'class="evidence-grid"',
    'class="worked-example"',
    'class="tool-questions"',
    'class="question-list"',
    'class="related-grid"',
    '"@type": "WebApplication"',
    '"@type": "BreadcrumbList"',
    '"@type": "FAQPage"',
    '<meta name="author" content="Paolo Pastorino">',
    '<meta property="og:site_name" content="London Advanced">',
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">'
  ]) {
    if (!toolHtml.includes(marker)) fail(`The enriched ${toolId} page is missing ${marker}.`);
  }
  const visibleQuestionCount = (toolHtml.match(/<details><summary>/g) || []).length;
  const schemaQuestionCount = (toolHtml.match(/"@type": "Question"/g) || []).length;
  if (visibleQuestionCount !== 3 || schemaQuestionCount !== 3) {
    fail(`${href} must contain three visible questions and three matching FAQ schema questions.`);
  }
  for (const internalHref of ["/methodology/", toolId === "london-dashboard" || toolId === "travel-fare-calculator" ? "/newsletter/" : "/events/"]) {
    if (!toolHtml.includes(`href="${internalHref}"`)) fail(`${href} is missing the contextual internal link to ${internalHref}`);
  }
}

for (const [label, file] of [
  ["English Dashboard", "dist/home/london-dashboard/index.html"],
  ["English Escape the Crowds", "dist/home/escape-the-crowds/index.html"],
  ["English fare calculator", "dist/home/travel-fare-calculator/index.html"],
  ["English Smart Navigation", "dist/home/smart-navigation/index.html"],
  ["English London by Mood", "dist/home/london-by-mood/index.html"],
  ["Italian Dashboard", "dist/it/strumenti/dashboard-londra/index.html"],
  ["Italian Escape the Crowds", "dist/it/strumenti/evita-la-folla/index.html"],
  ["Italian fare calculator", "dist/it/strumenti/calcolatore-tariffe-trasporti/index.html"],
  ["Italian Smart Navigation", "dist/it/strumenti/navigazione-intelligente/index.html"],
  ["Italian London by Mood", "dist/it/strumenti/londra-per-umore/index.html"]
]) {
  const html = requireFile(file);
  if (html.includes("Open directly") || html.includes("Apri direttamente") || html.includes('class="direct-link"')) {
    fail(`${label} must not show a redundant direct link.`);
  }
}

for (const [english, italian] of [
  ["/home/london-by-mood/", "/it/strumenti/londra-per-umore/"],
  ["/home/smart-navigation/", "/it/strumenti/navigazione-intelligente/"],
  ["/home/london-dashboard/", "/it/strumenti/dashboard-londra/"],
  ["/home/escape-the-crowds/", "/it/strumenti/evita-la-folla/"],
  ["/home/travel-fare-calculator/", "/it/strumenti/calcolatore-tariffe-trasporti/"]
]) {
  for (const [locale, route, alternate] of [["en", english, italian], ["it", italian, english]]) {
    const html = requireFile(`dist${route}index.html`);
    const nav = html.match(/<header class="site-nav">[\s\S]*?<\/header>/)?.[0] ?? "";
    for (const marker of [
      'class="desktop-nav"',
      'class="nav-dropdown mobile-menu"',
      `class="language-switch" href="${alternate}"`,
      `class="mobile-language-switch" href="${alternate}"`,
      `href="${locale === "it" ? "/it/#contatti" : "/#contact"}"`,
      `href="${locale === "it" ? "/it/strumenti/mercati/" : "/markets/"}"`,
      'class="site-search-link"',
      'class="mobile-search-link"',
      'data-tool-about'
    ]) {
      if (!nav.includes(marker)) fail(`${route} navigation is missing ${marker}.`);
    }
    if (nav.split(`href="${route}" aria-current="page"`).length !== 3 ||
        html.includes('id="tool-switcher"')) {
      fail(`${route} must identify the current tool in both menus and omit the legacy switcher.`);
    }
  }
}

const looFinderHtml = requireFile("dist/loo/index.html");
const italianLooFinderHtml = requireFile("dist/it/strumenti/trova-un-bagno/index.html");
const looFinderScript = requireFile("dist/loo/loo.js");
try {
  new vm.Script(looFinderScript, { filename: "dist/loo/loo.js" });
} catch (error) {
  fail(`dist/loo/loo.js has invalid JavaScript: ${error.message}`);
}
for (const marker of [
  '<html lang="en-GB">',
  '<link rel="canonical" href="https://www.londonadvanced.com/loo/">',
  'hreflang="it-IT"',
  '<link rel="stylesheet" href="/tool-page.css">',
  'id="nearby"',
  'id="search"',
  'id="results"',
  '/loo/loo.js'
]) {
  if (!looFinderHtml.includes(marker)) fail(`The native Loo Finder page is missing ${marker}.`);
}
for (const retiredPage of ["dist/loo/about/index.html", "dist/it/strumenti/trova-un-bagno/info/index.html"]) {
  if (fs.existsSync(path.join(projectRoot, retiredPage))) fail(`${retiredPage} must be retired in favour of the Loo Finder side panel.`);
}
for (const [label, html, methodologyHref] of [
  ["English Loo Finder", looFinderHtml, "/methodology/"],
  ["Italian Loo Finder", italianLooFinderHtml, "/it/metodologia/"]
]) {
  for (const marker of ['class="site-nav"', 'class="desktop-nav"', 'class="nav-dropdown mobile-menu"', 'class="loo-hero"', 'class="loo-footer"', 'class="about-panel loo-about-panel"', 'class="panel-close"', 'data-loo-about', `href="${methodologyHref}"`]) {
    if (!html.includes(marker)) fail(`${label} is missing ${marker}.`);
  }
  if (html.includes('/loo/about/') || html.includes('/trova-un-bagno/info/')) {
    fail(`${label} must not navigate to a standalone About page.`);
  }
  if (html.includes('<section class="hero">')) {
    fail(`${label} must not reuse the homepage hero class.`);
  }
  if (html.includes("Open directly") || html.includes("Apri direttamente") || html.includes('class="direct-link"')) {
    fail(`${label} must not show a redundant direct link.`);
  }
}
const redirects = requireFile("dist/_redirects");
for (const redirect of ["/loo/about/ /loo/?about=1 301", "/it/strumenti/trova-un-bagno/info/ /it/strumenti/trova-un-bagno/?about=1 301"]) {
  if (!redirects.includes(redirect)) fail(`The retired Loo Finder About route is missing redirect: ${redirect}`);
}
if (sitemap.includes("/loo/about/") || sitemap.includes("/trova-un-bagno/info/")) {
  fail("The sitemap must not list retired standalone Loo Finder About pages.");
}

for (const page of [
  { path: "dist/about/index.html", canonical: "https://www.londonadvanced.com/about/", type: "AboutPage" },
  { path: "dist/methodology/index.html", canonical: "https://www.londonadvanced.com/methodology/", type: "WebPage" }
]) {
  const html = requireFile(page.path);
  for (const marker of [
    `<link rel="canonical" href="${page.canonical}">`,
    `"@type": "${page.type}"`,
    '"@type": "BreadcrumbList"',
    '<meta name="author" content="Paolo Pastorino">',
    '<meta property="og:site_name" content="London Advanced">',
    '<link rel="stylesheet" href="/editorial.css">',
    '<script src="/editorial.js"></script>',
    'class="nav-dropdown tools-menu"',
    'class="nav-dropdown project-menu"',
    'class="nav-dropdown community-menu"'
  ]) {
    if (!html.includes(marker)) fail(`${page.path} is missing ${marker}.`);
  }
}

const editorialScript = requireFile("dist/editorial.js");
try {
  new vm.Script(editorialScript, { filename: "dist/editorial.js" });
} catch (error) {
  fail(`dist/editorial.js has invalid JavaScript: ${error.message}`);
}

if (!appText.includes('href="/about/"') || !appText.includes('href="/methodology/"')) {
  fail("The homepage navigation must link to About and Methodology.");
}

const journalIndex = requireFile("dist/journal/index.html");
const italianJournalIndex = requireFile("dist/it/journal/index.html");
for (const [label, html, canonical, alternate] of [
  ["English Journal", journalIndex, "https://www.londonadvanced.com/journal/", "https://www.londonadvanced.com/it/journal/"],
  ["Italian Journal", italianJournalIndex, "https://www.londonadvanced.com/it/journal/", "https://www.londonadvanced.com/journal/"]
]) {
  for (const marker of [
    `<link rel="canonical" href="${canonical}">`,
    `hreflang="en-GB"`,
    `hreflang="it-IT"`,
    `hreflang="x-default"`,
    '"@type": "CollectionPage"',
    '"@type": "ItemList"',
    '"@type": "BreadcrumbList"',
    'href="/journal.css"',
    `href="${new URL(alternate).pathname}"`
  ]) {
    if (!html.includes(marker)) fail(`${label} is missing ${marker}.`);
  }
}
for (const [label, html] of [["English homepage", homepageHtml], ["Italian homepage", italianHomepageHtml]]) {
  if (!html.includes('href="/journal.css"')) fail(`${label} must load the Journal card styles.`);
}
if (!homepageHtml.includes('href="/journal/"') || !italianHomepageHtml.includes('href="/it/journal/"')) {
  fail("Homepage Journal pathways must use the bilingual Journal indexes.");
}
if (!sitemap.includes("https://www.londonadvanced.com/journal/") || !sitemap.includes("https://www.londonadvanced.com/it/journal/")) {
  fail("The sitemap must include both Journal indexes.");
}
if (sitemap.includes("/_preview/")) fail("The sitemap must never expose draft Journal previews.");
const itineraryIndex = requireFile("dist/itineraries/index.html");
const italianItineraryIndex = requireFile("dist/it/itinerari/index.html");
for (const [label, html, canonical, alternate] of [
  ["English itineraries", itineraryIndex, "https://www.londonadvanced.com/itineraries/", "/it/itinerari/"],
  ["Italian itineraries", italianItineraryIndex, "https://www.londonadvanced.com/it/itinerari/", "/itineraries/"]
]) {
  for (const marker of [
    `<link rel="canonical" href="${canonical}">`,
    `href="${alternate}"`,
    '"@type": "CollectionPage"',
    '"@type": "ItemList"',
    'href="/itineraries.css"',
    'data-itinerary-search'
  ]) {
    if (!html.includes(marker)) fail(`${label} is missing ${marker}.`);
  }
}
if (!sitemap.includes("https://www.londonadvanced.com/itineraries/") || !sitemap.includes("https://www.londonadvanced.com/it/itinerari/")) {
  fail("The sitemap must include both itinerary indexes.");
}
const studioConfig = requireFile("dist/studio/config.yml");
for (const marker of [
  "publish_mode: editorial_workflow",
  "structure: multiple_files",
  "locales: [en, it]",
  "format: json",
  "editorial_status",
  "approval",
  "media_processing:",
  "name: itineraries",
  "folder: content/itineraries",
  "preview_path: \"itineraries/_preview/{{fields.itinerary_id}}\"",
  "name: social_settings",
  "file: content/social/settings.json",
  "name: social_posts",
  "folder: content/social/posts",
  "Approved for Metricool",
  "Planner post ID"
]) {
  if (!studioConfig.includes(marker)) fail(`Journal Studio config is missing ${marker}.`);
}
if (!headers.includes("/studio/*") || !headers.includes("X-Robots-Tag: noindex")) {
  fail("Journal Studio must be excluded from indexing at the HTTP header level.");
}
if (!wranglerText.includes('"/api/decap/auth"') || !wranglerText.includes('"/api/decap/callback"')) {
  fail("The Decap OAuth endpoints must run through the Worker.");
}
if (!wranglerText.includes('"/api/studio/media/commit"')) {
  fail("The resilient Studio media commit endpoint must run through the Worker.");
}

for (const { href } of expectedTools.values()) {
  if (!requireFile("dist/about/index.html").includes(`href="${href}"`)) fail(`The About page is missing a contextual link to ${href}`);
}
const aboutHtml = requireFile("dist/about/index.html");
const italianAboutHtml = requireFile("dist/it/chi-sono/index.html");
if (!aboutHtml.includes("website’s eleven free tools") || !aboutHtml.includes("Eleven practical ways to plan") || !aboutHtml.includes("11 free tools") || !aboutHtml.includes('href="/markets/"')) {
  fail("The English About page must describe and link all eleven tools.");
}
if (!italianAboutHtml.includes("dodici strumenti gratuiti") || !italianAboutHtml.includes('href="/it/cucine-del-mondo/"') || !italianAboutHtml.includes('href="/it/strumenti/mercati/"') || !italianAboutHtml.includes('href="/it/strumenti/trova-un-bagno/"') || !italianAboutHtml.includes('href="/it/strumenti/negozi-di-beneficenza/"') || !italianAboutHtml.includes('href="/it/strumenti/librerie/"') || !italianAboutHtml.includes('href="/meteo-dress/"')) {
  fail("The Italian About page must describe and link all twelve tools.");
}
if (/five free tools|Five practical ways|5 free tools/i.test(aboutHtml) || /I cinque strumenti gratuiti/i.test(italianAboutHtml)) {
  fail("The About pages still contain the retired five-tool wording.");
}

for (const marker of [
  'class="events-page-pathways"',
  'href="/home/london-dashboard/"',
  'href="/home/smart-navigation/"',
  'href="/home/escape-the-crowds/"',
  'href="/methodology/"'
]) {
  if (!eventsHtml.includes(marker)) fail(`The events page internal-linking section is missing ${marker}.`);
}

const newsletterInternalHtml = requireFile("dist/newsletter/index.html");
for (const marker of [
  'class="newsletter-discovery section-wrap"',
  'href="/events/"',
  'href="/home/london-by-mood/"',
  'href="/home/london-dashboard/"',
  'href="/about/"'
]) {
  if (!newsletterInternalHtml.includes(marker)) fail(`The newsletter internal-linking section is missing ${marker}.`);
}
if (!homepageHtml.includes('class="wordmark" href="#top"') || !homepageHtml.includes('aria-label="London Advanced home — back to top"')) {
  fail("The homepage wordmark must link back to the top of the page.");
}
for (const marker of [
  'id="contact"',
  'class="contact-nav" href="#contact"',
  'action="/api/contact"',
  'name="started_at"',
  'name="_honey"',
  'data-contact-form'
]) {
  if (!homepageHtml.includes(marker)) fail(`The contact experience is missing ${marker}.`);
}
if (homepageHtml.includes("formsubmit.co") || /mailto:[^\"']+@/i.test(homepageHtml)) {
  fail("The public homepage must not expose the delivery provider or target email address.");
}
for (const network of ["facebook", "instagram"]) {
  const count = (homepageHtml.match(new RegExp(`data-track="social:${network}"`, "g")) || []).length;
  if (count !== 1) fail(`The homepage must show the ${network} social link exactly once outside navigation; found ${count}.`);
}
const homepageFooter = homepageHtml.match(/<footer id="community">[\s\S]*?<\/footer>/)?.[0] || "";
if (homepageFooter.includes('class="social-links"')) fail("The homepage footer must not repeat the social links.");
if (!homepageFooter.includes('href="#contact"')) fail("The homepage footer must link to the contact form.");

for (const marker of [
  'id="newsletter"',
  'action="/api/subscribe"',
  'data-newsletter-form',
  'name="source" value="homepage"',
  'No spam',
  'never more than two or three times in a month'
]) {
  if (!homepageHtml.includes(marker)) fail(`The homepage newsletter experience is missing ${marker}.`);
}

const newsletterHtml = requireFile("dist/newsletter/index.html");
for (const marker of [
  '<link rel="canonical" href="https://www.londonadvanced.com/newsletter/">',
  'action="/api/subscribe"',
  'data-newsletter-form',
  'name="source" value="newsletter-page"',
  'No spam',
  'no fixed weekly schedule'
]) {
  if (!newsletterHtml.includes(marker)) fail(`The newsletter landing page is missing ${marker}.`);
}
const newsletterThanksHtml = requireFile("dist/newsletter/thanks/index.html");
if (!newsletterThanksHtml.includes("Check your inbox") || !newsletterThanksHtml.includes('href="/"')) {
  fail("The newsletter confirmation page must explain the next step and link home.");
}

const thankYouHtml = requireFile("dist/thank-you/index.html");
if (!thankYouHtml.includes("Thank you") || !thankYouHtml.includes('href="/"')) {
  fail("The thank-you page must confirm submission and link back to the homepage.");
}
const contactWorker = requireFile("worker/index.mjs");
for (const marker of ["/api/contact", "started_at", "ASSETS.fetch", "env.CONTACT_EMAIL", "CONTACT_DESTINATION"]) {
  if (!contactWorker.includes(marker)) fail(`The contact Worker is missing ${marker}.`);
}
for (const marker of ["/api/subscribe", "handleSubscribe", "EMAILOCTOPUS_API_KEY", "EMAILOCTOPUS_LIST_ID", "MEMBER_EXISTS_WITH_EMAIL_ADDRESS"]) {
  if (!contactWorker.includes(marker)) fail(`The newsletter Worker is missing ${marker}.`);
}

if (failures.length) {
  console.error("\nLondon Advanced validation failed:\n");
  failures.forEach((message, index) => console.error(`${index + 1}. ${message}`));
  process.exit(1);
}

console.log("London Advanced validation passed.");
console.log(`Checked ${requiredAssets.length} required assets and ${expectedTools.size} tool routes.`);
console.log("All tool destinations use the approved central configuration.");
