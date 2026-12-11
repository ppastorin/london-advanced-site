import {copyFile, mkdir, readFile, writeFile} from "node:fs/promises";
import {escapeHtml, footer, navigation, pageHead} from "./build-journal.mjs";
import {COPY} from "../day-trips/copy.mjs";
import {catalogueIndex, LIMITS, londonToday, searchTrips} from "../day-trips/engine.mjs";
import {iconMarkup} from "../day-trips/icons.mjs";
import {prepareCatalogue} from "../day-trips/catalogue.mjs";

const routes = {en: "/day-trips/", it: "/it/strumenti/gite-da-londra/"};
const source = "content/day-trips";

export async function buildDayTrips() {
  const [rawCatalogue, buses, timetable] = await Promise.all(["catalogue", "buses", "timetable"].map(async file =>
    JSON.parse(await readFile(`${source}/${file}.json`, "utf8"))));
  const catalogue = prepareCatalogue(rawCatalogue);
  // Keep the exact release reference in the source catalogue, outside the public build.
  delete timetable.source.url;
  await Promise.all([mkdir("dist/day-trips", {recursive: true}), mkdir("dist/data/day-trips", {recursive: true})]);
  await Promise.all([
    ...["app.mjs", "copy.mjs", "day-trips.css", "engine.mjs", "map.mjs", "icons.mjs"].map(file =>
      copyFile(`day-trips/${file}`, `dist/day-trips/${file}`)),
    writeFile("dist/data/day-trips/catalogue.json", JSON.stringify(catalogue, null, 2) + "\n"),
    writeFile("dist/data/day-trips/timetable.json", JSON.stringify(timetable) + "\n")
  ]);
  const today = londonToday();
  const sampleDate = Object.keys(timetable.dates).sort()
    .find(date => date >= today && new Date(date).getUTCDay() === 2);
  const trips = searchTrips(catalogueIndex(catalogue), timetable, {date: sampleDate, minutes: 120, railOnly: true});
  const examples = ["st-albans", "cambridge", "lewes", "rye"].map(id => trips.find(trip => trip.id === id)).filter(Boolean);
  for (const [locale, route] of Object.entries(routes)) {
    const t = COPY[locale];
    const alternateRoute = routes[locale === "en" ? "it" : "en"];
    const localDate = iso => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "it-IT",
      {dateStyle: "medium", timeZone: "UTC"}).format(new Date(iso));
    const it = locale === "it";
    const title = it ? "Gite da Londra in treno e autobus" : "Day Trips from London by Train and Bus";
    const description = it
      ? "Trova gite da Londra in treno e autobus entro una, due o tre ore. Filtra per stazione di partenza e controlla il rientro in giornata."
      : "Find car-free day trips from London in one, two or three hours. Compare departure stations, travel times and same-day returns by train or bus.";
    const head = pageHead({
      locale, route, alternateRoute, title: `${title} | London Advanced`,
      description, stylesheets: ["/day-trips/day-trips.css"],
      schema: {"@context": "https://schema.org", "@type": "WebApplication", name: t.title}
    });
    const html = `${head}
<body>${navigation(locale, "day-trips", alternateRoute)}
<main class="dt-main">
  <header class="dt-intro"><h1>${title}</h1><p>${description}</p></header>
  ${examples.length ? `<section class="dt-examples" aria-labelledby="dt-examples-title">
    <h2 id="dt-examples-title">${it ? "Quattro idee in treno entro due ore" : "Four train day trips in under two hours"}</h2>
    <p>${it ? "Esempi di andata per" : "Sample outward journeys for"} ${localDate(sampleDate)}. ${it ? "Usa i filtri per verificare gli orari e il rientro nella data scelta." : "Use the filters to check times and returns for your date."}</p>
    <ul>${examples.map(trip => {
      const terminal = timetable.stops[trip.plan.outward[0][0]].name;
      return `<li><strong>${escapeHtml(trip.visits[0].name)}</strong> <span>${it ? "da" : "from"} ${escapeHtml(terminal)} · ${trip.minutes} min</span></li>`;
    }).join("")}</ul>
  </section>` : ""}
  <noscript><p>${t.nojs}</p></noscript>
  <section data-day-trips hidden>
    <form class="dt-filters" id="day-trip-filters">
      <fieldset class="dt-budget"><legend>${t.budget}</legend><div>
        ${LIMITS.map((limit, i) => `<label><input type="radio" name="limit" value="${limit}"${limit === 120 ? " checked" : ""}><span>${t.time[i]}</span></label>`).join("")}
      </div></fieldset>
      <fieldset class="dt-feelings"><legend>${t.feeling} <small>${t.feelingHint}</small></legend>
        <div><button type="button" id="dt-any-theme" data-theme="any" aria-pressed="true">${iconMarkup("any")}${t.shortThemes.any}</button>
        ${catalogue.themes.map(theme => {
          return `<label data-theme="${theme}" title="${t.themes[theme]}"><input type="checkbox" name="feeling" value="${theme}" aria-label="${t.themes[theme]}"><span>${iconMarkup(theme)}${t.shortThemes[theme]}</span></label>`;
        }).join("")}</div>
      </fieldset>
      <details class="dt-options"><summary>${t.more}</summary><div>
      <label>${t.terminal}<select id="dt-terminal"><option value="">${t.any}</option></select></label>
      <label>${t.date}<input type="date" id="dt-date" required></label>
      <label>${t.weekday}<select id="dt-weekday"><option value="">${t.dateMode}</option>
        ${[1, 2, 3, 4, 5, 6, 0].map(day => `<option value="${day}">${t.days[day]}</option>`).join("")}</select>
      </label>
      <label class="dt-check"><input type="checkbox" id="dt-rail"> ${t.rail}</label>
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
    <p><a href="https://planarnetwork.github.io/gb-transit/feeds/using-this-data/#sources-and-licences">${t.railSource}</a>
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
