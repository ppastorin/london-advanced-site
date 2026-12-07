import {cp, mkdir, readFile, writeFile} from "node:fs/promises";
import path from "node:path";

const requested = process.argv[2];
if (!requested) throw new Error("Provide a separate output directory for the premium sandbox.");
const output = path.resolve(requested);
const dist = path.resolve("dist");
if (output === dist || output.startsWith(dist + path.sep) || dist.startsWith(output + path.sep)) {
  throw new Error("The sandbox output must be separate from production dist.");
}

const routes = {"bookshops": "Bookshops", "markets": "Markets Calendar", "day-trips": "Day Trips"};
const production = "https://www.londonadvanced.com";
const prototype = "prototypes/premium-access";

const dialog = `<dialog id="premium-dialog" aria-labelledby="premium-title">
  <div class="premium-dialog-header"><h2 id="premium-title"></h2><button id="premium-close" class="button" type="button" autofocus>Close</button></div>
  <form id="premium-prices">
    <p id="premium-reason"></p>
    <fieldset><legend>Both plans unlock all full tools</legend>
      <label class="premium-plan"><input type="radio" name="plan" value="pass" checked><span><strong>Explorer Pass</strong><b>£9.99</b><small>30 days · one-time payment</small></span></label>
      <label class="premium-plan"><input type="radio" name="plan" value="annual"><span><strong>Explorer Annual</strong><b>£39.99/year</b><small>Renews annually</small></span></label>
    </fieldset>
    <p class="premium-note">Prototype only. No payment or card details.</p>
    <button class="button primary" type="submit">Simulate upgrade</button>
  </form>
  <section id="premium-account" hidden>
    <p><strong></strong> · Full tools active</p>
    <p data-billing-date></p><p data-billing-note></p>
    <p class="premium-note">Simulated account and billing details.</p>
  </section>
</dialog>`;

function toolbar(current) {
  const links = Object.entries(routes).map(([route, name]) =>
    `<a href="/${route}/"${route === current ? ' aria-current="page"' : ''}>${name}</a>`).join("");
  return `<aside id="premium-preview" aria-label="Premium access sandbox">
    <div class="premium-preview-links"><strong>Premium sandbox</strong><nav class="premium-preview-links" aria-label="Sandbox tools">${links}</nav></div>
    <div class="premium-preview-controls">
      <label for="premium-scenario">Preview as</label>
      <select id="premium-scenario"><option value="free">Free</option><option value="premium">Premium</option><option value="expired">Expired</option></select>
      <span id="premium-status" role="status"></span>
      <button class="button" id="premium-entry" type="button" aria-haspopup="dialog">See premium plans</button>
    </div>
  </aside>${dialog}<script src="/premium-access/access.js"></script>`;
}

function sandboxPage(html, route) {
  return html
    .replace(/<(?:link|meta)\b[^>]*(?:rel="(?:canonical|alternate)"|name="robots")[^>]*>/g, "")
    .replace(/<script\b[^>]*src="\/(?:analytics|search)\.js(?:\?[^"]*)?"[^>]*><\/script>/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/\b(href|action)="\/(?!\/)([^"]*)"/g, (full, attr, asset) => {
      if (/\.(css|svg|m?js)(?:\?|$)/.test(asset)) return full;
      if (Object.hasOwn(routes, asset.split("/")[0])) return full;
      return `${attr}="${production}/${asset}"`;
    })
    .replace("<title>", '<meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/premium-access/access.css"><title>Sandbox · ')
    .replace("<body", "<body data-premium-preview")
    .replace(/<main\b[^>]*>/, main => main + toolbar(route))
    .replaceAll("All researched bookshops", "Matching bookshops");
}

await mkdir(output, {recursive: true});
const assets = [
  "styles.css", "tool-page.css", "journal.js", "search.css", "analytics.css", "support-cta.css",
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
await Promise.all(["access.css", "access.js"].map(file => cp(path.join(prototype, file), path.join(output, "premium-access", file))));
for (const route of Object.keys(routes)) {
  const page = sandboxPage(await readFile(path.join(dist, route, "index.html"), "utf8"), route);
  await writeFile(path.join(output, route, "index.html"), page);
  if (route === "bookshops") await writeFile(path.join(output, "index.html"), page);
}
console.log(`Built premium sandbox at ${output}`);
