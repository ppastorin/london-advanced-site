import { loadRestaurantReviews } from "./reviews.mjs";
import { reviewCopy } from "./review-copy.mjs";
import { copy, geographicLabel } from "./copy.mjs";
import { externalLink, matchesVenues, mealPrice, venuePlaces } from "./catalogue.mjs";

const byId = id => document.getElementById("wc-" + id);
const locale = document.documentElement.lang.startsWith("it") ? "it" : "en";
const t = copy[locale];
const reviewText = reviewCopy[locale];
const language = locale === "it" ? "it-IT" : "en-GB";
const label = value => geographicLabel(value, locale);
const currency = new Intl.NumberFormat(language, { style: "currency", currency: "GBP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const ratingNumber = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dates = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "Europe/London" });
const escape = value => String(value ?? "").replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

const pageSize = 12;
const dialog = byId("dialog");
const about = byId("about");
const details = byId("details");
const slider = byId("price");
let catalogue = [];
let restaurantMap;
let reviewLoad;
let limit = pageSize;
let reviewSummaries;
let summaryRequest = 0;

function options(select, values) {
  const previous = select.value;
  select.replaceChildren(new Option(t.all, ""), ...[...new Set(values)]
    .sort((a, b) => label(a).localeCompare(label(b), language)).map(value => new Option(label(value), value)));
  select.value = values.includes(previous) ? previous : "";
}

function planningPrice(venue) {
  const price = mealPrice(venue);
  if (price === null) return t.unknown;
  if (venue.total) return `${currency.format(price)} · ${t.example}`;
  const low = Number(venue.legacyLow);
  const range = low > 0 && low < price ? `${currency.format(low)}–${currency.format(price)}` : `${t.upTo} ${currency.format(price)}`;
  return range + " · " + t.estimate;
}

function cardRating(id) {
  if (reviewSummaries === undefined) return "";
  if (reviewSummaries === null) return escape(reviewText.cardUnavailable);
  const rating = reviewSummaries.get(id);
  if (!rating) return escape(reviewText.cardEmpty);
  return `<span class="wc-card-score"><span aria-hidden="true">★</span> <strong>${ratingNumber.format(rating.average)} / 5</strong></span>
    <span>${escape(reviewText.cardCount(rating.count))}</span>`;
}

async function loadReviewSummaries() {
  const request = ++summaryRequest;
  try {
    const response = await fetch("/api/world-cuisines/review-summaries", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Review summaries unavailable");
    const { summaries } = await response.json();
    if (request !== summaryRequest) return;
    reviewSummaries = new Map(Object.entries(summaries));
  } catch {
    if (request !== summaryRequest) return;
    reviewSummaries = null;
  }
  for (const rating of byId("cards").querySelectorAll("[data-review-venue]")) {
    rating.innerHTML = cardRating(rating.dataset.reviewVenue);
  }
}

function card(venue) {
  return `<article class="wc-card">
    <p class="wc-category">${escape(label(venue.country))}</p>
    <h3><button type="button" class="wc-card-link" data-venue="${venue.id}" aria-haspopup="dialog" aria-label="${escape(t.viewLabel(venue.name))}">${escape(venue.name)}<span aria-hidden="true">→</span></button></h3>
    <p class="wc-note">${escape(label(venue.area))}${venue.station ? " · " + escape(venue.station) : ""}</p>
    <div class="wc-card-meta">
      <p class="wc-card-rating" data-review-venue="${venue.id}">${cardRating(venue.id)}</p>
      <p class="wc-price">${escape(planningPrice(venue))}</p>
    </div>
  </article>`;
}

function renderDirectory() {
  const continent = byId("continent").value;
  const byContinent = continent ? catalogue.filter(venue => venue.continent === continent) : catalogue;
  options(byId("place"), byContinent.flatMap(venuePlaces));
  const budget = slider.value === slider.max ? null : slider.valueAsNumber;
  const displayedBudget = budget === null ? t.anyPrice : `${t.upTo} ${currency.format(budget)}`;
  byId("price-value").value = displayedBudget;
  slider.setAttribute("aria-valuetext", displayedBudget);
  const results = matchesVenues(byContinent, {
    place: byId("place").value, area: byId("area").value, budget,
    menuOnly: byId("menu-only").checked, order: byId("sort").value,
    search: byId("search").value, locale: language,
  }, label);
  byId("result-count").textContent = t.results(results.length);
  byId("cards").innerHTML = results.length ? results.slice(0, limit).map(card).join("") : `<p>${t.noResults}</p>`;
  byId("more").hidden = results.length <= limit;
  restaurantMap?.setRestaurants(results);
}

function link(value, text) {
  const href = externalLink(value);
  return href ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>` : "";
}

function priceDetails(venue) {
  if (mealPrice(venue) === null) return `<p>${t.noMeal}</p>`;
  const items = [[venue.main, venue.mainPrice], [venue.starter, venue.starterPrice]]
    .filter(([name, amount]) => name && Number(amount) > 0)
    .map(([name, amount]) => `${escape(name)} · ${currency.format(Number(amount))}`);
  const evidence = venue.priceEvidence ? t[venue.priceEvidence] : "";
  const checked = /^\d{4}-\d{2}-\d{2}$/.test(venue.priceDate) ? dates.format(new Date(venue.priceDate + "T12:00:00Z")) : "";
  return `<p><strong>${escape(planningPrice(venue))}</strong></p>
    ${items.length ? `<p>${items.join(" / ")}</p>` : ""}
    <p class="wc-note">${venue.total ? t.pricedMeal : t.estimatedMeal} ${evidence}</p>
    ${checked ? `<p class="wc-note">${t.priceDate} ${checked}</p>` : ""}`;
}

function updateVenueLink(id) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("venue", id);
  else url.searchParams.delete("venue");
  window.history.replaceState(window.history.state, "", url);
}

function openVenue(venue) {
  reviewLoad?.abort();
  reviewLoad = new AbortController();
  const venueLinks = [link(venue.website, t.website), link(venue.map, t.directions)].filter(Boolean);
  const sources = venue.priceSources.map((source, i) =>
    link(source, venue.priceSources.length === 1 ? t.priceSource : `${t.priceSource} ${i + 1}`)).filter(Boolean);
  details.innerHTML = `<p class="wc-category">${escape(label(venue.country))}</p>
    <h2 id="wc-dialog-title" tabindex="-1">${escape(venue.name)}</h2><p>${escape(venue.address)}</p>
    <p class="wc-note">${escape(t.check)}</p>
    ${venueLinks.length ? `<div class="wc-links">${venueLinks.join("")}</div>` : ""}
    ${venue.dishes ? `<section><h3>${t.dishes}</h3><p>${escape(venue.dishes)}</p></section>` : ""}
    <section><h3>${t.meal}</h3>${priceDetails(venue)}
      ${sources.length ? `<div class="wc-links">${sources.join("")}</div>` : ""}</section>
    <section id="wc-review-panel" hidden></section>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  byId("dialog-title").focus({ preventScroll: true });
  updateVenueLink(venue.id);
  void loadRestaurantReviews(venue, byId("review-panel"), locale, reviewLoad.signal);
}

function filterChanged() {
  limit = pageSize;
  renderDirectory();
}

byId("about-open").addEventListener("click", () => {
  about.showModal();
  about.scrollTop = 0;
  byId("about-title").focus({ preventScroll: true });
});
byId("filters").addEventListener("input", filterChanged);
byId("filters").addEventListener("submit", event => event.preventDefault());
byId("filters").addEventListener("reset", () => setTimeout(() => {
  for (const id of ["continent", "place", "area", "sort"]) byId(id).selectedIndex = 0;
  filterChanged();
}));
byId("sort").addEventListener("change", filterChanged);
byId("more").addEventListener("click", () => {
  limit += pageSize;
  renderDirectory();
  const buttons = byId("cards").querySelectorAll("[data-venue]");
  buttons[limit - pageSize]?.focus();
});
byId("cards").addEventListener("click", event => {
  const button = event.target.closest("[data-venue]");
  const venue = button && catalogue.find(item => item.id === button.dataset.venue);
  if (venue) openVenue(venue);
});
dialog.addEventListener("review-withdrawn", loadReviewSummaries);
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  reviewLoad?.abort();
  updateVenueLink("");
  if (document.activeElement === document.body) byId("search").focus({ preventScroll: true });
});

async function loadAccountAvailability() {
  try {
    const response = await fetch("/api/account/options", { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const options = await response.json();
    byId("account").hidden = false;
    byId("signup").hidden = !options.signupOpen;
    byId("registration-status").hidden = Boolean(options.signupOpen);
  } catch {
    // The directory and the About content remain available during account service outages.
  }
}

void loadAccountAvailability();
void loadReviewSummaries();

try {
  const response = await fetch("/data/world-cuisines/catalogue.json");
  if (!response.ok) throw new Error("Catalogue request failed");
  catalogue = await response.json();
  if (!Array.isArray(catalogue) || catalogue.length === 0) throw new Error("Invalid catalogue");
  options(byId("continent"), catalogue.map(venue => venue.continent));
  options(byId("area"), catalogue.map(venue => venue.area));
  slider.max = Math.ceil(Math.max(0, ...catalogue.map(venue => mealPrice(venue) ?? 0))) + 1;
  slider.defaultValue = slider.max;
  slider.value = slider.max;

  for (const id of ["filters", "sort-control", "layout"]) byId(id).hidden = false;
  renderDirectory();

  const direct = new URLSearchParams(window.location.search).get("venue");
  const venue = direct && catalogue.find(item => item.id === direct);
  if (venue) openVenue(venue);

  try {
    const { createRestaurantMap } = await import("./map.mjs");
    restaurantMap = createRestaurantMap(byId("map"), byId("map-status"), byId("fit"), openVenue, t);
    renderDirectory();
  } catch {
    byId("map").hidden = true;
    byId("fit").hidden = true;
    byId("map-status").textContent = t.mapUnavailable;
    byId("map-status").hidden = false;
  }
} catch {
  byId("result-count").textContent = "";
  byId("error").hidden = false;
}
