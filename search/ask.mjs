import { londonToday, validDate } from "../markets/engine.mjs";

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const italianWeekdays = ["domenica", "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato"];
const areas = new Map([
  ["north", "North"], ["nord", "North"], ["south", "South"], ["sud", "South"],
  ["east", "East"], ["est", "East"], ["west", "West"], ["ovest", "West"],
  ["central", "Central"], ["centre", "Central"], ["centro", "Central"]
]);
const weekdayPattern = new RegExp(`\\b(${[...weekdays, ...italianWeekdays].join("|")})\\b`);
const dateHint = /\b(on|next|prossim[oa]|dopodomani|yesterday|ieri|january|february|march|april|may|june|july|august|september|october|november|december|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b|\b\d{1,2}[/.\-]\d{1,2}\b/;
const placeTail = /\s+(?:on|il|del|this|next|today|tomorrow|oggi|domani|quest[oa]|prossim[oa]|(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|domenica|lunedi|martedi|mercoledi|giovedi|venerdi|sabato)|\d)\b.*$/i;

function fold(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function calendarDate(query, now) {
  const iso = query.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (iso) return validDate(iso) ? { date: iso } : { needsDate: true };
  if (/\b(this weekend|questo fine settimana)\b/.test(query)) return { weekend: true };

  const today = londonToday(now);
  const date = new Date(`${today}T00:00:00Z`);
  const weekday = query.match(weekdayPattern)?.[1];
  if (weekday) {
    const target = weekdays.includes(weekday) ? weekdays.indexOf(weekday) : italianWeekdays.indexOf(weekday);
    const current = date.getUTCDay();
    const weekOffset = (current + 6) % 7;
    const nextWeek = /\bnext\b|\bprossim[oa]\b/.test(query);
    const days = nextWeek ? 7 - weekOffset + (target + 6) % 7 : (target - current + 7) % 7;
    date.setUTCDate(date.getUTCDate() + days);
  } else if (/\b(tomorrow|domani)\b/.test(query)) {
    date.setUTCDate(date.getUTCDate() + 1);
  } else if (!/\b(today|oggi)\b/.test(query)) {
    return dateHint.test(query) ? { needsDate: true } : {};
  }
  return { date: date.toISOString().slice(0, 10) };
}

function placeAfter(value, pattern) {
  return value.match(pattern)?.[1]?.replace(placeTail, "").replace(/[?!.]+$/, "").trim() || "";
}

function resolveMarkets(value, query, locale, now) {
  const place = placeAfter(value, /\b(?:in|near|around|at|a|di|vicino a)\s+(.+)$/i);
  const areaPrefix = query.match(/\b(north|south|east|west|central) london (?:flea |farmers |craft )?markets?\b/)?.[1];
  const areaName = areaPrefix || fold(place).replace(/^(?:london|londra)\s+/u, "").replace(/\s+(?:london|londra)$/u, "");
  const area = areas.get(areaName) || "";
  const calendar = calendarDate(query, now);
  const marketQuery = area || /^(?:london|londra|me|here|qui)$/i.test(place) ? "" : place;
  return { kind: "markets", area, marketQuery, ...calendar, locale };
}

export function marketDestination(request, selectedDate = request.date) {
  const params = new URLSearchParams({ view: "list" });
  if (request.area) params.set("area", request.area);
  if (request.marketQuery) params.set("q", request.marketQuery);
  if (validDate(selectedDate)) {
    params.set("from", selectedDate);
    params.set("until", selectedDate);
  } else if (request.weekend) {
    params.set("weekend", "1");
  }
  const route = request.locale === "it" ? "/it/strumenti/mercati/" : "/markets/";
  return `${route}?${params}#wknd-market-results`;
}

export function resolveQuestion(question, locale, now = new Date()) {
  const value = question.trim().slice(0, 240);
  const query = fold(value);
  if (/\b(?:markets?|mercat[oi]|mercatin[oi])\b/.test(query) &&
      !/\b(?:articles?|journal|itinerar\w*|guide|articol[oi]|guida)\b/.test(query)) {
    const markets = resolveMarkets(value, query, locale, now);
    if (markets.area || markets.marketQuery || markets.date || markets.weekend || markets.needsDate ||
        /^(?:markets?|mercat[oi]|mercatin[oi]|markets calendar|calendario dei mercati)[?.!]*$/.test(query)) return markets;
  }
  if (/\b(?:charity shops?|negozi[o]? solidal[ei]|negozi[o]? di beneficenza)\b/.test(query) &&
      !/\b(?:articles?|journal|itinerar\w*|guide|articol[oi]|guida)\b/.test(query)) {
    const nearby = /\b(?:near me|nearby|around me|vicino a me|nelle vicinanze|qui vicino)\b/.test(query);
    const place = nearby ? "" : placeAfter(value, /\b(?:near|in|around|at|vicino a|a|zona)\s+(.+)$/i);
    const route = locale === "it" ? "/it/strumenti/negozi-di-beneficenza/" : "/charity-shops/";
    const options = new URLSearchParams(nearby ? { nearby: "1" } : place ? { place } : {});
    return { kind: "charity", nearby, place, url: options.size ? `${route}#${options}` : route };
  }
  const prefix = /^(?:(?:please\s+)?(?:find|show|open|look for)(?:\s+me)?\s+|(?:trova|cerca|mostrami|apri)\s+)/i;
  const subject = value.replace(prefix, "").replace(/^l[’'](?=itinerario|articolo)/i, "");
  const editorial = subject.match(/^(?:the\s+)?(?:itinerary|article|itinerario|articolo)(?:\s+(?:for|about|di|su|per))?\s+(.+)|^(?:the\s+)?(.+?)\s+(?:itinerary|article)[?.!]*$/i);
  return { kind: "search", query: (editorial?.[1] || editorial?.[2] || subject).replace(/^the\s+/i, "") };
}
