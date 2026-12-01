import {COPY} from "./copy.mjs";
import {availableDate, catalogueIndex, formatTime, LIMITS, londonToday, minutesOf, railTicketLink, searchTrips, STAGES, transitLink} from "./engine.mjs";
import {drawJourney} from "./map.mjs";

const locale = document.documentElement.lang.startsWith("it") ? "it" : "en";
const t = COPY[locale];
const root = document.querySelector("[data-day-trips]");
const find = id => document.getElementById(id);
const status = find("day-trip-status");
const form = find("day-trip-filters");
const groups = find("day-trip-results");
const panel = find("day-trip-details");
const today = londonToday();
const formatDate = iso => new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB",
  {dateStyle: "full", timeZone: "UTC"}).format(new Date(iso));
const fmt = minutes => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function link(text, href) {
  const a = node("a", text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

async function load(file) {
  const response = await fetch(`/data/day-trips/${file}.json`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
}

function tags(themes) {
  const list = node("ul", null, "dt-tags");
  for (const theme of themes) list.append(node("li", t.themes[theme]));
  return list;
}

function tripName(trip) {
  return trip.title?.[locale] ?? trip.visits.map(visit => visit.name).join(" · ");
}

function renderJourney(trip, timetable, coastline, date) {
  const stops = timetable.stops;
  const plan = trip.plan;
  const heading = node("h2", tripName(trip));
  heading.id = "day-trip-detail-title";
  heading.tabIndex = -1;
  const summary = node("p", `${fmt(trip.minutes)} ${t.travel} · ${formatDate(date)}`, "dt-detail-summary");
  const figure = node("figure", null, "dt-map");
  const canvas = node("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const caption = node("figcaption", t.outlineNote);
  const markers = node("ol", null, "dt-markers");
  markers.setAttribute("aria-label", t.outline);
  figure.append(canvas, caption, markers);
  const body = node("div", null, "dt-journey");
  for (const stage of STAGES) {
    const legs = plan[stage];
    if (!legs.length) continue;
    const name = node("h3", `${t[stage]} · ${fmt(minutesOf(legs))}`);
    const list = node("ol", null, "dt-legs");
    for (const [origin, destination, departure, arrival, mode, operator] of legs) {
      const item = node("li");
      const from = stops[origin], to = stops[destination];
      item.append(
        node("strong", `${formatTime(departure)} ${from.name}`),
        node("strong", `${formatTime(arrival)} ${to.name}`),
        node("span", `${mode === "rail" ? t.train : t[mode]}${operator ? ` · ${operator}` : ""}`)
      );
      const links = node("div", null, "dt-leg-links");
      links.append(link(t.map, transitLink(from, to)));
      const provider = timetable.busProviders[origin] ?? timetable.busProviders[destination];
      if (provider) links.append(link(t.busTickets, provider.tickets));
      item.append(links);
      list.append(item);
    }
    body.append(name, list);
    const rail = legs.filter(leg => leg[4] !== "bus");
    if (rail.length) {
      const [origin, , departure] = rail[0];
      body.append(link(t.railTickets, railTicketLink(origin, rail.at(-1)[1], date, departure)));
    }
  }
  if (trip.visits.some(visit => visit.access.localityGateway)) body.append(node("p", t.gateway, "dt-notice"));
  if (trip.pois.length) {
    const places = node("ul", null, "dt-sights");
    for (const poi of trip.pois) places.append(node("li", poi.name));
    body.append(node("h3", t.visit), places, node("p", t.poisNote, "dt-notice"));
  }
  panel.replaceChildren(heading, summary, figure, body);
  panel.hidden = false;
  const refreshMap = () => {
    const names = drawJourney(canvas, plan, stops, coastline) ?? [];
    markers.replaceChildren(...names.map(name => node("li", name)));
  };
  refreshMap();
  return {heading, refreshMap};
}

try {
  const [catalogue, timetable, coastline] = await Promise.all(["catalogue", "timetable", "coastline"].map(load));
  const index = catalogueIndex(catalogue);
  const dates = Object.keys(timetable.dates).sort();
  const dateInput = find("dt-date");
  const dayInput = find("dt-weekday");
  const terminal = find("dt-terminal");
  const lastDay = dates.at(-1);
  const firstDay = availableDate(dates, today);
  let selectedId, refreshMap;
  const originChoices = timetable.terminals.filter(code =>
    timetable.legs.some(leg => leg[0] === code && leg[2] >= 480 && leg[2] <= 660));
  originChoices.sort((a, b) => timetable.stops[a].name.localeCompare(timetable.stops[b].name));
  for (const code of originChoices) terminal.add(new Option(timetable.stops[code].name, code));
  const coverage = find("day-trip-coverage");
  coverage.textContent = `${t.coverage} ${formatDate(dates[0])} ${t.to} ${formatDate(lastDay)}.`;
  const supported = new Set(timetable.profiles.flatMap(profile => Object.keys(profile)));
  const pending = find("day-trip-review-list");
  const reviewed = index.filter(trip => trip.visits.length === 1 && !supported.has(trip.id));
  for (const trip of reviewed.sort((a, b) => tripName(a).localeCompare(tripName(b)))) {
    const reason = trip.visits[0].access.status === "review" ? t.reviewReason : t.noPlan;
    const item = node("li", `${tripName(trip)} · ${reason}`);
    pending.append(item);
  }
  find("day-trip-review-summary").textContent = `${t.reviewed} (${reviewed.length})`;
  const source = find("day-trip-rail-source");
  source.href = timetable.source.url;
  root.hidden = false;
  if (!firstDay) {
    form.hidden = true;
    status.textContent = t.expired;
  } else {
    dateInput.min = firstDay;
    dateInput.max = lastDay;
    dateInput.value = firstDay;
    const size = new ResizeObserver(() => refreshMap?.());
    size.observe(panel);

    function render() {
      refreshMap = undefined;
      const date = dayInput.value ? availableDate(dates, today, dayInput.value) : dateInput.value;
      if (dayInput.value) dateInput.value = date ?? "";
      if (!date || date < firstDay || !Object.hasOwn(timetable.dates, date)) {
        status.textContent = t.invalidDate;
        groups.replaceChildren();
        panel.hidden = true;
        return;
      }
      const filters = {
        date, minutes: Number(find("dt-limit").value), theme: find("dt-feeling").value,
        terminal: terminal.value, railOnly: find("dt-rail").checked, villages: find("dt-villages").checked
      };
      const trips = searchTrips(index, timetable, filters);
      status.textContent = trips.length ? `${t.result} ${formatDate(date)} (${trips.length})` : t.empty;
      groups.replaceChildren();
      if (!trips.length) { panel.hidden = true; return; }
      const current = trips.find(trip => trip.id === selectedId) ??
        (matchMedia("(max-width: 720px)").matches ? undefined : trips[0]);
      selectedId = current?.id;
      panel.hidden = !current;
      if (current) refreshMap = renderJourney(current, timetable, coastline, date).refreshMap;

      for (const [bandIndex, limit] of LIMITS.entries()) {
        const sectionTrips = trips.filter(trip => trip.band === limit);
        if (!sectionTrips.length) continue;
        const section = node("section", null, "dt-band");
        section.append(node("h2", t.bands[bandIndex]));
        for (const trip of sectionTrips) {
          const name = tripName(trip);
          const card = node("article", null, "dt-card");
          const button = node("button", t.select);
          button.type = "button";
          button.setAttribute("aria-label", `${t.select} · ${name}`);
          button.setAttribute("aria-controls", panel.id);
          button.setAttribute("aria-pressed", String(trip.id === selectedId));
          button.addEventListener("click", () => {
            selectedId = trip.id;
            groups.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
            button.setAttribute("aria-pressed", "true");
            const detail = renderJourney(trip, timetable, coastline, date);
            refreshMap = detail.refreshMap;
            detail.heading.focus({preventScroll: true});
            if (matchMedia("(max-width: 720px)").matches) {
              panel.scrollIntoView({block: "start"});
            }
          });
          const start = timetable.stops[trip.plan.outward[0][0]].name;
          const end = timetable.stops[trip.plan.outward.at(-1)[1]].name;
          card.append(node("h3", name), node("p", `${fmt(trip.minutes)} · ${start} → ${end}`), tags(trip.themes), button);
          section.append(card);
        }
        groups.append(section);
      }
    }

    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("change", event => {
      if (event.target === dateInput) dayInput.value = "";
      render();
    });
    render();
  }
} catch (error) {
  console.error(error);
  status.textContent = t.failure;
}
