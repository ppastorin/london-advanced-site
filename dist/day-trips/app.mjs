import {COPY} from "./copy.mjs";
import {availableDate, catalogueIndex, formatTime, LIMITS, londonToday, minutesOf, railTicketLink, searchTrips, STAGES} from "./engine.mjs";
import {drawJourney, journeyPins, osmLink} from "./map.mjs";
import {featuredThemes, iconMarkup} from "./icons.mjs";

const locale = document.documentElement.lang.startsWith("it") ? "it" : "en";
const t = COPY[locale];
const premium = window.laPremium;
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
let activeMap;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function link(text, href, className) {
  const a = node("a", text, className);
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
  for (const theme of themes) {
    const badge = node("li");
    badge.dataset.theme = theme;
    badge.append(icon(theme), t.themes[theme]);
    list.append(badge);
  }
  return list;
}

function icon(name, className) {
  const item = node("span", null, className);
  item.setAttribute("aria-hidden", "true");
  item.innerHTML = iconMarkup(name);
  return item;
}

function tripName(trip) {
  return trip.title?.[locale] ?? trip.visits.map(visit => visit.name).join(" · ");
}

function showJourney(trip, timetable, date, fromButton) {
  root.hidden = true;
  status.hidden = true;
  groups.hidden = true;
  const back = node("button", t.back, "dt-back");
  back.type = "button";
  const close = () => {
    activeMap?.remove();
    activeMap = undefined;
    panel.replaceChildren();
    panel.hidden = true;
    root.hidden = false;
    status.hidden = false;
    groups.hidden = false;
    fromButton.focus({preventScroll: true});
    fromButton.scrollIntoView({block: "center", behavior: "instant"});
  };
  back.addEventListener("click", close);
  panel.onkeydown = event => {
    if (event.key === "Escape" && !event.defaultPrevented) close();
  };

  const heading = node("h2", tripName(trip));
  heading.id = "day-trip-detail-title";
  heading.tabIndex = -1;
  const summary = node("p", `${fmt(trip.minutes)} ${t.travel} · ${formatDate(date)}`, "dt-detail-summary");
  const layout = node("div", null, "dt-detail-grid");
  const figure = node("figure", null, "dt-map");
  const map = node("div", null, "dt-map-tiles");
  map.setAttribute("aria-label", t.outline);
  const mapNote = node("p", t.mapFailure, "dt-notice");
  mapNote.hidden = true;
  const caption = node("figcaption", t.outlineNote);
  caption.append(" ", link(t.map, osmLink(trip.visits[0])));
  const pins = journeyPins(trip, timetable.stops);
  figure.append(map, mapNote, caption);

  const journey = node("section", null, "dt-journey");
  journey.append(node("h3", t.timetables), node("p", t.timetableNote, "dt-notice"));
  for (const stage of STAGES) {
    const legs = trip.plan[stage];
    if (!legs.length) continue;
    const block = node("section", null, "dt-stage");
    block.append(node("h4", `${t[stage]} · ${fmt(minutesOf(legs))}`));
    const links = node("div", null, "dt-timetable-links");
    const rail = legs.filter(leg => leg[4] !== "bus");
    if (rail.length) {
      const [origin, , departure] = rail[0];
      links.append(link(t.railTickets, railTicketLink(origin, rail.at(-1)[1], date, departure)));
    }
    const busLinks = new Set();
    const list = node("ol", null, "dt-legs");
    for (const [origin, destination, departure, arrival, mode, operator, , boarding = [origin, destination]] of legs) {
      const item = node("li");
      item.append(
        node("span", `${mode === "rail" ? t.train : t[mode]}${operator ? ` · ${operator}` : ""}`, "dt-mode"),
        node("strong", `${formatTime(departure)} ${timetable.stops[boarding[0]].name}`),
        node("strong", `${formatTime(arrival)} ${timetable.stops[boarding[1]].name}`)
      );
      if (mode === "bus") {
        const providers = [timetable.busProviders[destination], timetable.busProviders[origin]].filter(Boolean);
        const provider = providers.find(provider => provider.service === operator) ??
          Object.values(timetable.busProviders).find(provider => provider.service === operator) ?? providers[0];
        const timetableUrl = boarding[0] !== origin ?
          `https://bustimes.org/stops/${boarding[0]}` : provider?.source;
        if (timetableUrl && !busLinks.has(timetableUrl)) {
          links.append(link(`${t.busTimetable} · ${operator}`, timetableUrl));
          if (provider?.tickets) links.append(link(t.busTickets, provider.tickets, "dt-secondary-link"));
          busLinks.add(timetableUrl);
        }
      }
      list.append(item);
    }
    block.append(links, list);
    journey.append(block);
  }
  if (trip.visits.some(visit => visit.access.localityGateway)) journey.append(node("p", t.gateway, "dt-notice"));
  layout.append(figure, journey);
  panel.replaceChildren(back, heading, summary, tags(trip.themes));
  for (const place of trip.visits) {
    if (place.description?.[locale]) panel.append(node("p", place.description[locale]));
    if (place.distance) panel.append(node("p", `${place.distance.km} km · ${t.distance}`, "dt-notice"));
    if (place.access.note?.[locale]) {
      const note = node("p", place.access.note[locale], "dt-notice");
      if (place.access.source) note.append(" ", link(t.accessInfo, place.access.source));
      panel.append(note);
    }
  }
  const sightWebsites = new Set(trip.pois.map(poi => poi.website));
  const visitorLinks = node("ul", null, "dt-visitor-links");
  for (const place of trip.visits) {
    if (!place.website || sightWebsites.has(place.website)) continue;
    const label = trip.visits.length > 1 ? `${t.visitorInfo} · ${place.name}` : t.visitorInfo;
    const item = node("li");
    item.append(link(label, place.website));
    visitorLinks.append(item);
  }
  if (visitorLinks.childElementCount) panel.append(visitorLinks);
  panel.append(layout);
  if (trip.pois.length) {
    const sights = node("section", null, "dt-sights");
    const list = node("ul");
    for (const poi of trip.pois) {
      const item = node("li");
      item.append(poi.website ? link(poi.name, poi.website) : poi.name);
      list.append(item);
    }
    sights.append(node("h3", t.visit), list, node("p", t.poisNote, "dt-notice"));
    panel.append(sights);
  }
  panel.hidden = false;
  heading.focus({preventScroll: true});
  panel.scrollIntoView({block: "start", behavior: "instant"});
  const showFallback = () => { mapNote.hidden = false; };
  drawJourney(map, pins, showFallback).then(instance => {
    if (map.isConnected) activeMap = instance;
    else instance?.remove();
  }).catch(() => {
    map.hidden = true;
    showFallback();
  });
}

try {
  const [catalogue, timetable] = await Promise.all(["catalogue", "timetable"].map(load));
  const index = catalogueIndex(catalogue);
  const dates = Object.keys(timetable.dates).sort();
  const dateInput = find("dt-date");
  const dayInput = find("dt-weekday");
  const terminal = find("dt-terminal");
  const anyTheme = find("dt-any-theme");
  const themeInputs = Array.from(form.querySelectorAll('input[name="feeling"]'));
  const firstDay = availableDate(dates, today);
  const lastDay = dates.at(-1);
  const originChoices = timetable.terminals.filter(code =>
    timetable.legs.some(leg => leg[0] === code && leg[2] >= 480 && leg[2] <= 660));
  originChoices.sort((a, b) => timetable.stops[a].name.localeCompare(timetable.stops[b].name));
  for (const code of originChoices) terminal.add(new Option(timetable.stops[code].name, code));
  find("day-trip-coverage").textContent = `${t.coverage} ${formatDate(dates[0])} ${t.to} ${formatDate(lastDay)}.`;
  root.hidden = false;
  if (!firstDay) {
    form.hidden = true;
    status.textContent = t.expired;
  } else {
    dateInput.min = firstDay;
    dateInput.max = lastDay;
    const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
    dateInput.value = availableDate(dates, tomorrow) ?? firstDay;

    function render() {
      const themes = themeInputs.filter(input => input.checked).map(input => input.value);
      anyTheme.setAttribute("aria-pressed", String(!themes.length));
      const date = dayInput.value ? availableDate(dates, today, dayInput.value) : dateInput.value;
      if (dayInput.value) dateInput.value = date ?? "";
      groups.replaceChildren();
      if (!date || date < firstDay || !Object.hasOwn(timetable.dates, date)) {
        status.textContent = t.invalidDate;
        return;
      }
      const filters = {
        date, minutes: Number(form.elements.limit.value), themes,
        terminal: terminal.value, railOnly: find("dt-rail").checked
      };
      const trips = searchTrips(index, timetable, filters);
      status.textContent = trips.length ? `${t.result} ${formatDate(date)} (${trips.length})` : t.empty;
      for (const [bandIndex, limit] of LIMITS.entries()) {
        const matches = trips.filter(trip => trip.band === limit);
        if (!matches.length) continue;
        const sectionTrips = premium ? premium.sample(matches, "trips", 2) : matches;
        const section = node("section", null, "dt-band");
        const heading = node("h2", t.bands[bandIndex]);
        heading.dataset.tripBand = limit;
        heading.tabIndex = -1;
        section.append(heading);
        const list = node("ul", null, "dt-cards");
        for (const trip of sectionTrips) {
          const name = tripName(trip);
          const selectedTheme = featuredThemes.find(key => themes.includes(key) && trip.themes.includes(key));
          const theme = selectedTheme ?? (trip.visits.length > 1 ? "villages" :
            featuredThemes.find(key => trip.themes.includes(key)) ?? "any");
          const row = node("li");
          const button = node("button", null, "dt-card");
          const origin = trip.plan.outward[0][0];
          const start = timetable.stops[origin].name;
          const station = origin === "LBG" ? start : start.replace(/^London /, "");
          const usingBus = trip.plan.outward.some(leg => leg[4] !== "rail");
          const usingRail = trip.plan.outward.some(leg => leg[4] === "rail");
          const mode = usingBus ? (usingRail ? t.usesBus : t.bus) : t.train;
          button.type = "button";
          button.dataset.theme = theme;
          button.setAttribute("aria-label", `${t.select} · ${name} · ${fmt(trip.minutes)} · ${mode} · ${start} · ${t.themes[theme] ?? t.any}`);
          button.setAttribute("aria-controls", panel.id);
          button.addEventListener("click", () => showJourney(trip, timetable, date, button));

          const identity = node("span", null, "dt-card-identity");
          const meta = node("span", null, "dt-card-meta");
          meta.append(node("span", t.shortThemes[theme], "dt-card-theme"),
            node("span", station, "dt-card-station"));
          const walk = trip.visits.find(place => place.access.walk)?.access.walk;
          if (walk) meta.append(node("span", `+ ${walk.distanceKm} km ${t.onFoot}`, "dt-card-station"));
          identity.append(node("strong", name), meta);

          const travel = node("span", null, "dt-card-travel");
          travel.append(node("span", fmt(trip.minutes), "dt-duration"));
          const modeIcons = node("span", null, "dt-card-mode");
          modeIcons.title = mode;
          if (usingRail) modeIcons.append(icon("train"));
          if (usingBus) modeIcons.append(icon("bus"));
          travel.append(modeIcons);

          button.append(icon(theme, "dt-card-icon"), identity, travel);
          row.append(button);
          list.append(row);
        }
        section.append(list);
        if (!sectionTrips.length) section.append(node("p", "No demo destinations match these filters in this band."));
        premium?.resultGate(section, matches.length - sectionTrips.length, "Unlock all matching day trips in this travel band.",
          () => groups.querySelector(`[data-trip-band="${limit}"]`)?.focus());
        groups.append(section);
      }
    }

    premium?.subscribe(() => {
      panel.querySelector(".dt-back")?.click();
      render();
    });
    anyTheme.addEventListener("click", () => {
      for (const input of themeInputs) input.checked = false;
      render();
    });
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
