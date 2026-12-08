// Apply preview-only changes to the pinned copy of the separate Mood repository.
function replace(source, before, after) {
  if (!source.includes(before)) throw new Error(`Mood sandbox source changed near ${before.slice(0, 70)}`);
  return source.replace(before, after);
}

export function adaptMood(source) {
  const places = source.replaceAll('"/api/pois"', '"/data/premium-places.json"')
    .replaceAll('"/pois-snapshot.json"', '"/data/premium-places.json"');
  let app = replace(places, 'function renderResults() {', `window.laPremium.subscribe(() => {
  if (elements.results.querySelector(".results-heading")) renderResults();
});

function renderResults() {`);
  app = replace(app, '  const results = rankPois(state.pois, {', '  const context = {');
  app = replace(app, '    wander: state.wander,\n  });', `    wander: state.wander,
  };
  const results = rankPois(state.pois, context);
  const premium = window.laPremium;
  const visible = premium.sample(results, "places", 1);`);
  app = replace(app, '`Showing ${results.length} places within about ${state.maxTravelMinutes} minutes by ${TRAVEL_MODES[state.travelMode].label}`',
    '`${premium.isPremium() ? "Showing " : "Demo: " + visible.length + " of "}${results.length} places within about ${state.maxTravelMinutes} minutes by ${TRAVEL_MODES[state.travelMode].label}`');
  app = replace(app, '  if (results.length) {\n    const list', '  if (visible.length) {\n    const list');
  app = replace(app, '    results.forEach((result, index)', '    visible.forEach((result, index)');
  app = replace(app, '"Increase the journey time or choose another starting point."',
    'results.length ? "No demo places match this search." : "Increase the journey time or choose another starting point."');
  return replace(app, '  elements.results.replaceChildren(content);',
    `  elements.results.replaceChildren(content);
  premium.resultGate(elements.results, results.length - visible.length, "Unlock the full set of places for this mood and starting point.", () => {
    const heading = elements.results.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus();
  });`);
}

export function adaptNavigator(source) {
  let app = replace(source,
    'await api(`/api/pois?limit=2000&content=${encodeURIComponent(PLACES_CONTENT_VERSION)}`,{cache:"no-store"})',
    'await api("/data/premium-places.json")');
  app = replace(app, '  for(const match of matches)state.placesById.set(match.id,match);', `  for(const match of matches)state.placesById.set(match.id,match);
  if (dropHiddenStops() && state.baseRoute) {
    drawRoute(state.baseRoute);
    renderItinerary();
    refreshItineraryRoute();
  }`);
  app = replace(app, 'function renderMatchViews(){', `const premium = window.laPremium;
const demoPlaces = () => premium.sample(state.matches, "places", 1);
function dropHiddenStops() {
  if (premium.isPremium()) return false;
  const allowed = new Set(demoPlaces().map(place => place.id));
  const kept = state.selectedIds.filter(id => allowed.has(id));
  if (kept.length === state.selectedIds.length) return false;
  state.selectedIds = kept;
  state.customOrder = false;
  return true;
}
premium.subscribe(() => {
  if (!state.discoveryLine) return;
  if (dropHiddenStops() && state.baseRoute) {
    drawRoute(state.baseRoute);
    refreshItineraryRoute();
  }
  renderMatchViews();
  renderItinerary();
  persistItinerary();
});

function renderMatchViews(){
  const visible = demoPlaces();`);
  app = replace(app, 'el.results_list.replaceChildren(...state.matches.map(card));el.results_section.hidden=false;',
    `el.results_list.replaceChildren(...visible.map(card));el.results_section.hidden=false;
  if (!visible.length && state.matches.length) {
    const note = document.createElement("p");
    note.textContent = "No demo stops match this route.";
    el.results_list.append(note);
  }
  premium.resultGate(el.results_list, state.matches.length - visible.length,
    "Unlock all the places along this walking route.", () => el.results_list.querySelector("button")?.focus());`);
  app = replace(app, '  for(const place of state.matches){\n    const selectedIndex', '  for(const place of visible){\n    const selectedIndex');
  // Use session storage so the private preview does not retain addresses or route stops after the tab closes.
  return app.replaceAll("localStorage.", "sessionStorage.");
}
