import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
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

function renderAbout(locale, indexable) {
  const a = copy[locale].about;
  return `<details class="wc-about" id="about">
    <summary>${escapeHtml(a.label)}</summary>
    <div class="wc-about-content">
      <h2>${escapeHtml(a.selectionHeading)}</h2>
      <p>${escapeHtml(a.selection)}</p>
      <p>${escapeHtml(a.screening)}</p>
      <h2>${escapeHtml(a.planningHeading)}</h2>
      <p>${escapeHtml(a.planning)}</p>
      <h2>${escapeHtml(a.reviewsHeading)}</h2>
      ${indexable ? "" : `<p class="wc-note">${escapeHtml(a.preview)}</p>`}
      <ol>
        <li><a href="${memberRoutes[locale]}?flow=signup">${escapeHtml(a.signup)}</a>. ${escapeHtml(a.verify)}</li>
        <li>${escapeHtml(a.write)}</li>
      </ol>
      <p>${escapeHtml(a.moderation)}</p>
    </div>
  </details>`;
}

function renderPage(locale, indexable) {
  const t = copy[locale];
  const route = routes[locale];
  const alternateRoute = routes[locale === "en" ? "it" : "en"];
  const head = pageHead({
    locale, route, alternateRoute, title: `${t.title} | London Advanced`,
    description: t.description, noindex: !indexable,
    schema: { "@context": "https://schema.org", "@type": "WebApplication", name: t.title },
    stylesheets: ["/journal.css", "/world-cuisines/leaflet.css", "/world-cuisines/MarkerCluster.css", "/world-cuisines/world-cuisines.css"],
  });
  return `${head}
<body>
${navigation(locale, "world-cuisines", alternateRoute)}
<main class="wc-main" id="wc-main">
  <header class="wc-intro">
    <h1>${t.title}</h1>
    ${t.introduction.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("\n    ")}
    <p id="wc-count" hidden></p>
  </header>
  <p class="wc-account-links"><a href="${memberRoutes[locale]}">${memberCopy[locale].login}</a> · <a href="${memberRoutes[locale]}?flow=signup">${memberCopy[locale].signup}</a></p>
  ${renderAbout(locale, indexable)}
  <noscript><p>${t.noScript}</p></noscript>
  <form id="wc-filters" class="wc-filters" hidden>
    <div class="wc-filter-grid">
      <label class="wc-search">${t.search}<input id="wc-search" type="search" placeholder="${t.searchHint}"></label>
      <label>${t.continent}<select id="wc-continent"></select></label>
      <label>${t.place}<select id="wc-place"></select></label>
      <label>${t.area}<select id="wc-area"></select></label>
    </div>
    <div class="wc-budget">
      <div><div class="wc-budget-label"><label for="wc-price">${t.maximum}</label><output id="wc-price-value" for="wc-price">${t.anyPrice}</output></div>
        <input type="range" id="wc-price" min="0" step="1" aria-describedby="wc-price-note" aria-valuetext="${t.anyPrice}">
      </div>
      <p class="wc-note" id="wc-price-note">${t.priceNote}</p>
    </div>
    <div class="wc-filter-extra"><label><input id="wc-menu-only" type="checkbox"> ${t.menuOnly}</label>
      <button type="reset" class="wc-text-button">${t.reset}</button></div>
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
</main>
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

export function worldCuisinesBuildOptions(args, env) {
  const isWorkersPreview = env.WORKERS_CI === "1" &&
    env.WORKERS_CI_BRANCH === "codex/world-cuisines-staging";
  const isPreview = isWorkersPreview || args.includes("--drafts") || args.includes("--world-cuisines-staging");
  const isPublic = args.includes("--world-cuisines-public");
  return { preview: isPreview || isPublic, indexable: isPublic && !isPreview };
}

export function addWorldCuisinesPreviewNavigation(html, relative, preview = true) {
  const clean = html.replace(/<a data-world-cuisines-preview[^>]*>[\s\S]*?<\/a>/g, "");
  if (!preview || relative.startsWith("studio/")) return clean;
  const locale = /<html[^>]+lang="it/.test(clean) ? "it" : "en";
  const dayTrips = locale === "it" ? "/it/strumenti/gite-da-londra/" : "/day-trips/";
  const route = routes[locale];
  const active = relative === `${route.slice(1)}index.html` ? ' aria-current="page"' : "";
  const title = escapeHtml(copy[locale].nav);
  const description = escapeHtml(copy[locale].description);
  const withNavigation = clean.replace(/<header class="(?:site-nav(?: legal-nav)?|portal-nav)">[\s\S]*?<\/header>/, header =>
    header.replace(/<a\s+href="[^"]+"[^>]*>[\s\S]*?<\/a>/g, match => {
      if (!match.startsWith(`<a href="${dayTrips}"`)) return match;
      const label = match.includes("<strong>") ? `<span>${description}</span><strong>${title}</strong>` : title;
      return `${match}<a data-world-cuisines-preview href="${route}"${active}>${label}</a>`;
    }));
  if (!["index.html", "it/index.html"].includes(relative)) return withNavigation;
  const tool = `<a data-world-cuisines-preview class="app-card" href="${route}"><div class="app-copy"><h3>${title}</h3>
    <p>${description}</p><span class="app-action">${locale === "it" ? "Apri lo strumento" : "Open tool"} <b aria-hidden="true">→</b></span></div></a>`;
  return withNavigation.replace(/<a class="app-card app-10"[^>]*>[\s\S]*?<\/a>/, match => match + tool);
}

export async function buildWorldCuisines({ preview = false, indexable = false, output = "dist" } = {}) {
  const en = path.join(output, folder);
  const it = path.join(output, routes.it.slice(1));
  const data = path.join(output, "data", folder);
  if (!preview) {
    await Promise.all([en, it, data].map(directory => rm(directory, { recursive: true, force: true })));
    return;
  }
  const source = JSON.parse(await readFile("content/world-cuisines/catalogue.json", "utf8"));
  const catalogue = publicCatalogue(source);
  await Promise.all([path.join(en, "images"), it, data].map(directory => mkdir(directory, { recursive: true })));
  await Promise.all([
    writeFile(path.join(en, "index.html"), renderPage("en", indexable)),
    writeFile(path.join(it, "index.html"), renderPage("it", indexable)),
    writeFile(path.join(data, "catalogue.json"), JSON.stringify(catalogue) + "\n"),
    copyFile("members/copy.mjs", path.join(en, "member-copy.mjs")),
    ...clientFiles.map(file => copyFile(path.join(folder, file), path.join(en, file))),
    ...leafletImages.map(file => copyFile(path.join("node_modules/leaflet/dist/images", file), path.join(en, "images", file))),
    ...Object.entries(vendors).map(([name, sourceFile]) =>
      copyFile(path.join("node_modules", sourceFile), path.join(en, name))),
  ]);
}
