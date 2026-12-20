import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml, footer, navigation, pageHead } from "./build-journal.mjs";
import { publicCatalogue } from "../world-cuisines/catalogue.mjs";
import { copy, routes } from "../world-cuisines/copy.mjs";
import { copy as memberCopy, routes as memberRoutes } from "../members/copy.mjs";

const folder = "world-cuisines";
const leafletImages = ["layers.png", "layers-2x.png", "marker-icon.png"];
const clientFiles = ["app.mjs", "catalogue.mjs", "copy.mjs", "map.mjs", "reviews.mjs", "review-copy.mjs", "world-cuisines.css"];
const vendors = {
  "leaflet.js": "leaflet/dist/leaflet.js",
  "leaflet.css": "leaflet/dist/leaflet.css",
  "leaflet.LICENSE": "leaflet/LICENSE",
  "leaflet.markercluster.js": "leaflet.markercluster/dist/leaflet.markercluster.js",
  "MarkerCluster.css": "leaflet.markercluster/dist/MarkerCluster.css",
  "leaflet.markercluster.LICENSE": "leaflet.markercluster/MIT-LICENCE.txt",
};

function renderAbout(locale) {
  const t = copy[locale];
  const a = t.about;
  return `<dialog class="wc-dialog" id="wc-about" aria-labelledby="wc-about-title">
  <form class="wc-dialog-controls" method="dialog"><button class="wc-button" type="submit">${t.close}</button></form>
  <div class="wc-dialog-body wc-about-content">
    <h2 id="wc-about-title" tabindex="-1">${escapeHtml(a.title)}</h2>
    <h3>${escapeHtml(a.selectionHeading)}</h3>
    <p>${escapeHtml(a.selection)}</p>
    <p>${escapeHtml(a.screening)}</p>
    <h3>${escapeHtml(a.planningHeading)}</h3>
    <p>${escapeHtml(a.planning)}</p>
    <h3>${escapeHtml(a.reviewsHeading)}</h3>
    <p id="wc-registration-status">${escapeHtml(a.availability)}</p>
    <ol><li>${escapeHtml(a.signup)} <a id="wc-signup" href="${memberRoutes[locale]}?from=world-cuisines&amp;flow=signup" hidden>${escapeHtml(memberCopy[locale].signup)}</a></li><li>${escapeHtml(a.write)}</li></ol>
    <p>${escapeHtml(a.moderation)}</p>
  </div>
</dialog>`;
}

function renderPage(locale, indexable, foodArticle) {
  const t = copy[locale];
  const it = locale === "it";
  const route = routes[locale];
  const canonical = `https://www.londonadvanced.com${route}`;
  const alternateRoute = routes[locale === "en" ? "it" : "en"];
  const head = pageHead({
    locale, route, alternateRoute, title: `${t.title} | London Advanced`,
    description: t.description, noindex: !indexable,
    schema: {
      "@context": "https://schema.org", "@type": "CollectionPage",
      "@id": `${canonical}#webpage`, url: canonical, name: t.title, description: t.description,
      inLanguage: it ? "it-IT" : "en-GB", isAccessibleForFree: true,
      isPartOf: { "@id": "https://www.londonadvanced.com/#website" },
    },
    stylesheets: ["/journal.css", "/world-cuisines/leaflet.css", "/world-cuisines/MarkerCluster.css", "/world-cuisines/world-cuisines.css"],
  });
  return `${head}
<body>
${navigation(locale, "world-cuisines", alternateRoute)}
<main class="wc-main" id="wc-main">
  <header class="wc-intro">
    <div class="wc-title-row"><h1>${t.title}</h1><button class="wc-text-button" id="wc-about-open" type="button" aria-haspopup="dialog" aria-controls="wc-about">${t.about.label}</button><a id="wc-account" href="${memberRoutes[locale]}?from=world-cuisines" hidden>${escapeHtml(memberCopy[locale].title)}</a></div>
    ${t.introduction.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}
  </header>
  <noscript><p>${t.noScript}</p></noscript>
  <form id="wc-filters" class="wc-filters" hidden>
    <div class="wc-filter-grid">
      <label class="wc-search">${t.search}<input id="wc-search" type="search" placeholder="${t.searchHint}"></label>
      <label>${t.continent}<select id="wc-continent"></select></label>
      <label>${t.place}<select id="wc-place"></select></label>
      <label>${t.area}<select id="wc-area"></select></label>
    </div>
    <div class="wc-filter-options">
      <div class="wc-budget">
        <div class="wc-budget-label"><label for="wc-price">${t.maximum}</label><output id="wc-price-value" for="wc-price">${t.anyPrice}</output></div>
        <input type="range" id="wc-price" min="0" step="1" aria-describedby="wc-price-note" aria-valuetext="${t.anyPrice}">
      </div>
      <div class="wc-filter-actions">
        <label><input id="wc-menu-only" type="checkbox"> ${t.menuOnly}</label>
        <button type="reset" class="wc-text-button">${t.reset}</button>
      </div>
    </div>
    <p class="wc-note" id="wc-price-note">${t.priceNote}</p>
  </form>
  <div class="wc-results-bar">
    <h2 id="wc-result-count" role="status" aria-live="polite">${t.loading}</h2>
    <label id="wc-sort-control" hidden>${t.sort}
      <select id="wc-sort">
        <option value="catalogue">${t.catalogue}</option><option value="name">${t.name}</option><option value="price">${t.price}</option>
      </select>
    </label>
  </div>
  <p id="wc-error" role="alert" hidden>${t.error}</p>
  <div class="wc-layout" id="wc-layout" hidden>
    <section class="wc-map-panel" aria-labelledby="wc-map-title">
      <div class="wc-map-header"><h3 id="wc-map-title">${t.map}</h3><button id="wc-fit" class="wc-button" type="button" disabled>${t.fit}</button></div>
      <div id="wc-map" role="region" aria-label="${t.map}"></div>
      <p class="wc-note wc-map-status" id="wc-map-status" role="status" hidden></p>
      <p class="wc-note wc-map-note">${t.mapNote} <a href="https://postcodes.io/docs/licences/">${t.coordinates}</a></p>
    </section>
    <section class="wc-list" aria-label="${t.list}"><div class="wc-cards" id="wc-cards"></div>
      <button type="button" id="wc-more" class="wc-button" hidden>${t.more}</button></section>
  </div>
  <nav class="wc-related" aria-label="${t.related}">
    <a href="${it ? "/it/strumenti/mercati/" : "/markets/"}">${t.markets}</a>
    <a href="${it ? "/it/journal/" : "/journal/"}${escapeHtml(foodArticle.slug)}/">${t.foodMarkets}</a>
  </nav>
</main>
${renderAbout(locale)}
<dialog class="wc-dialog" id="wc-dialog" aria-labelledby="wc-dialog-title">
  <form class="wc-dialog-controls" method="dialog"><button class="wc-button" type="submit">${t.close}</button></form>
  <div class="wc-dialog-body" id="wc-details"></div>
</dialog>
${footer(locale)}
<script defer src="/world-cuisines/leaflet.js"></script>
<script defer src="/world-cuisines/leaflet.markercluster.js"></script>
<script type="module" src="/world-cuisines/app.mjs"></script>
<script src="/journal.js"></script>
</body></html>
`;
}

export function addWorldCuisinesNavigation(html, relative) {
  if (relative.startsWith("studio/")) return html;
  const locale = /<html[^>]+lang="it/.test(html) ? "it" : "en";
  const dayTrips = locale === "it" ? "/it/strumenti/gite-da-londra/" : "/day-trips/";
  const route = routes[locale];
  const active = relative === `${route.slice(1)}index.html` ? ' aria-current="page"' : "";
  const title = escapeHtml(copy[locale].nav);
  const short = escapeHtml(copy[locale].short);
  return html.replace(/<header class="(?:site-nav(?: legal-nav)?|portal-nav|search-header|calendar-nav)">[\s\S]*?<\/header>/, header => {
    if (header.includes(`href="${route}"`)) return header;
    return header.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, link => {
      if (!link.includes(`href="${dayTrips}"`)) return link;
      const label = link.includes("<strong>") ? `<span>${short}</span><strong>${title}</strong>` : title;
      return `${link}<a href="${route}"${active}>${label}</a>`;
    });
  });
}

export async function buildWorldCuisines({ indexable = true, output = "dist" } = {}) {
  const en = path.join(output, folder);
  const it = path.join(output, routes.it.slice(1));
  const data = path.join(output, "data", folder);
  const [catalogue, englishArticle, italianArticle] = await Promise.all([
    readFile("content/world-cuisines/catalogue.json", "utf8").then(JSON.parse).then(publicCatalogue),
    readFile("content/journal/london-neighbourhood-food-markets.en.json", "utf8").then(JSON.parse),
    readFile("content/journal/london-neighbourhood-food-markets.it.json", "utf8").then(JSON.parse),
  ]);
  await Promise.all([path.join(en, "images"), it, data].map(directory => mkdir(directory, { recursive: true })));
  await Promise.all([
    writeFile(path.join(en, "index.html"), renderPage("en", indexable, englishArticle)),
    writeFile(path.join(it, "index.html"), renderPage("it", indexable, italianArticle)),
    writeFile(path.join(data, "catalogue.json"), JSON.stringify(catalogue) + "\n"),
    copyFile("members/copy.mjs", path.join(en, "member-copy.mjs")),
    ...clientFiles.map(file => copyFile(path.join(folder, file), path.join(en, file))),
    ...leafletImages.map(file => copyFile(path.join("node_modules/leaflet/dist/images", file), path.join(en, "images", file))),
    ...Object.entries(vendors).map(([name, sourceFile]) =>
      copyFile(path.join("node_modules", sourceFile), path.join(en, name))),
  ]);
  return catalogue;
}
