import {copyFile, mkdir, readFile, writeFile} from "node:fs/promises";
import {footer, navigation, pageHead} from "./build-journal.mjs";
import {COPY} from "../day-trips/copy.mjs";
import {LIMITS} from "../day-trips/engine.mjs";
import {iconMarkup} from "../day-trips/icons.mjs";

const routes = {en: "/day-trips/", it: "/it/strumenti/gite-da-londra/"};
const source = "content/day-trips";

export async function buildDayTrips() {
  const [catalogue, buses] = await Promise.all(["catalogue", "buses"].map(async file =>
    JSON.parse(await readFile(`${source}/${file}.json`, "utf8"))));
  await Promise.all([mkdir("dist/day-trips", {recursive: true}), mkdir("dist/data/day-trips", {recursive: true})]);
  await Promise.all([
    ...["app.mjs", "copy.mjs", "day-trips.css", "engine.mjs", "map.mjs", "icons.mjs"].map(file =>
      copyFile(`day-trips/${file}`, `dist/day-trips/${file}`)),
    ...["catalogue", "timetable"].map(file =>
      copyFile(`${source}/${file}.json`, `dist/data/day-trips/${file}.json`))
  ]);
  for (const [locale, route] of Object.entries(routes)) {
    const t = COPY[locale];
    const alternateRoute = routes[locale === "en" ? "it" : "en"];
    const localDate = iso => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "it-IT",
      {dateStyle: "medium", timeZone: "UTC"}).format(new Date(iso));
    const head = pageHead({
      locale, route, alternateRoute, title: `${t.title} | London Advanced`,
      description: t.description, stylesheets: ["/day-trips/day-trips.css"], noindex: true,
      schema: {"@context": "https://schema.org", "@type": "WebApplication", name: t.title}
    });
    const html = `${head}
<body>${navigation(locale, "day-trips", alternateRoute)}
<main class="dt-main">
  <header class="dt-intro"><h1>${t.title}</h1><p>${t.description}</p></header>
  <noscript><p>${t.nojs}</p></noscript>
  <section data-day-trips hidden>
    <form class="dt-filters" id="day-trip-filters">
      <fieldset class="dt-budget"><legend>${t.budget}</legend><div>
        ${LIMITS.map((limit, i) => `<label><input type="radio" name="limit" value="${limit}"${limit === 120 ? " checked" : ""}><span>${t.time[i]}</span></label>`).join("")}
      </div></fieldset>
      <fieldset class="dt-feelings"><legend>${t.feeling}</legend>
        <div>${["any", ...catalogue.themes].map(theme => {
          const label = t.themes[theme] ?? t.any;
          const value = theme === "any" ? "" : theme;
          return `<label data-theme="${theme}" title="${label}"><input type="radio" name="feeling" value="${value}" aria-label="${label}"${value ? "" : " checked"}><span>${iconMarkup(theme)}${t.shortThemes[theme]}</span></label>`;
        }).join("")}</div>
      </fieldset>
      <details class="dt-options"><summary>${t.more}</summary><div>
      <label>${t.terminal}<select id="dt-terminal"><option value="">${t.any}</option></select></label>
      <label>${t.date}<input type="date" id="dt-date" required></label>
      <label>${t.weekday}<select id="dt-weekday"><option value="">${t.dateMode}</option>
        ${[1, 2, 3, 4, 5, 6, 0].map(day => `<option value="${day}">${t.days[day]}</option>`).join("")}</select>
      </label>
      <label class="dt-check"><input type="checkbox" id="dt-rail"> ${t.rail}</label>
      <label class="dt-check"><input type="checkbox" id="dt-villages"> ${t.villages}</label>
      </div></details>
    </form>
  </section>
  <p id="day-trip-status" role="status" aria-live="polite">${t.loading}</p>
  <div id="day-trip-results"></div>
  <section class="dt-details" id="day-trip-details" aria-labelledby="day-trip-detail-title" hidden></section>
  <details class="dt-source">
    <summary>${t.source}</summary>
    <p id="day-trip-coverage"></p>
    <p>${t.methodology}</p>
    <p><a id="day-trip-rail-source" href="https://planarnetwork.github.io/gb-transit/feeds/">${t.railSource}</a>
    · <a href="https://raildata.org.uk/">Rail Delivery Group</a>
    · <a href="https://naptan.dft.gov.uk/">Department for Transport / NaPTAN</a>
    · <a href="https://www.nationalrail.co.uk/developers/knowledgebase-data-feeds/">National Rail Enquiries</a>
    · <a href="https://www.gov.uk/guidance/find-and-use-bus-open-data">Bus Open Data Service</a></p>
    <p>${t.busCoverage}</p>
    <ul>${buses.map(b => `<li><a href="${b.source}">${b.operator} ${b.route}</a> · ${localDate(b.from)} – ${localDate(b.until)}</li>`).join("")}</ul>
  </details>
</main>
${footer(locale)}<script type="module" src="/day-trips/app.mjs"></script><script src="/journal.js"></script>
</body></html>
`;
    await mkdir(`dist${route}`, {recursive: true});
    await writeFile(`dist${route}index.html`, html);
  }
}
