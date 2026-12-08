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

export function adaptNavigatorPage(html) {
  const button = '<button id="route-button" class="primary" disabled>Find walking route</button>';
  return replace(html, button, `${button}
          <div id="navigator-preview" aria-labelledby="navigator-preview-title">
            <h3 id="navigator-preview-title" tabindex="-1">Detours along your route</h3>
            <p id="navigator-preview-status" role="status">Choose two points to see what’s along the walk.</p>
            <div id="navigator-premium-callout" hidden>
              <p>See every matching stop and add detours to your itinerary.</p>
            </div>
            <button id="navigator-example" type="button" class="text-button" disabled>Try Waterloo to St Paul’s</button>
            <ul id="navigator-categories" aria-label="Matching places by category" hidden></ul>
            <a href="#results-section" id="navigator-view-detours" hidden>View detours</a>
            <button id="navigator-widen" type="button" class="text-button" hidden>Search within 500 m</button>
          </div>`);
}

export function adaptNavigator(source) {
  let app = replace(source,
    'await api(`/api/pois?limit=2000&content=${encodeURIComponent(PLACES_CONTENT_VERSION)}`,{cache:"no-store"})',
    'await api("/data/premium-places.json")');
  app = replace(app, '    renderCategories();', `    renderCategories();
    document.getElementById("navigator-example").disabled = false;`);
  app = replace(app, '  el.route_button.addEventListener("click",()=>calculateBaseRoute({resetStops:true}));', `  el.route_button.addEventListener("click",()=>calculateBaseRoute({resetStops:true}));
  document.getElementById("navigator-example").addEventListener("click", () => {
    setPoint("start", {lat:51.5041, lon:-0.1133, label:"Waterloo"}, {skipBikes:true});
    setPoint("end", {lat:51.5122, lon:-0.0966, label:"St Paul’s"});
    el.start_query.value = state.start.label;
    el.end_query.value = state.end.label;
    setCategories(true);
    document.querySelector('#corridor button[data-value="200"]').click();
    calculateBaseRoute({resetStops:true, savedExample:true});
  });
  document.getElementById("navigator-widen").addEventListener("click", () =>
    document.querySelector('#corridor button[data-value="500"]').click());`);
  app = replace(app, 'async function calculateBaseRoute({resetStops=false,restoring=false}={}){',
    'async function calculateBaseRoute({resetStops=false,restoring=false,savedExample=false}={}){');
  app = replace(app,
    'const payload=await api("/api/route",{method:"POST",body:JSON.stringify({start:state.start,end:state.end})});',
    `const payload = savedExample ? await api("/premium-access/waterloo-st-pauls.json") :
      await api("/api/route", {method:"POST",body:JSON.stringify({start:state.start,end:state.end})});`);
  app = replace(app, 'state.baseRoute=payload;state.discoveryLine=', 'state.baseRoute={...payload,savedExample};state.discoveryLine=');
  app = replace(app, '  el.route_button.disabled=true;message(', `  setPreviewStatus("Calculating your walking route…");
  el.route_button.disabled=true;message(`);
  app = replace(app, '}catch(error){if(revision===state.routeRevision)message(localizeError(error.message),true)}finally{el.route_button.disabled=!(state.start&&state.end)}', ` }catch(error){
    if (revision === state.routeRevision) {
      const detail = localizeError(error.message);
      setPreviewStatus("Couldn’t update the walking route. " + detail);
      message(detail, true);
    }
  }finally{el.route_button.disabled=!(state.start&&state.end)}`);
  app = replace(app, 'function clearRouteResults(){state.routeRevision++;', `function clearRouteResults(){
  setPreviewStatus("Choose two points to see what’s along the walk.");
  state.routeRevision++;`);
  app = replace(app, '  for(const match of matches)state.placesById.set(match.id,match);', `  for(const match of matches)state.placesById.set(match.id,match);
  if (dropHiddenStops() && state.baseRoute) {
    drawRoute(state.baseRoute);
    renderItinerary();
    refreshItineraryRoute();
  }`);
  app = replace(app, 'function renderMatchViews(){', `const premium = window.laPremium;
const demoPlaces = () => premium.sample(state.matches, "places", 1);
const premiumCallout = document.getElementById("navigator-premium-callout");
const previewTitle = document.getElementById("navigator-preview-title");
const previewStatus = document.getElementById("navigator-preview-status");
const previewCategories = document.getElementById("navigator-categories");
const previewLink = document.getElementById("navigator-view-detours");
const previewWiden = document.getElementById("navigator-widen");

function setPreviewStatus(text) {
  previewStatus.textContent = text;
  previewCategories.hidden = true;
  previewLink.hidden = true;
  previewWiden.hidden = true;
  premiumCallout.hidden = true;
  premium.resultGate(premiumCallout, 0);
}

function renderPreview(visible) {
  const total = state.matches.length;
  const free = !premium.isPremium();
  const scope = " within " + state.corridor + " m of the route";
  const selectedCategory = document.querySelector("#categories input:checked");
  const status = total
    ? total + (total === 1 ? " matching place" : " matching places") + scope + "."
    : selectedCategory ? "No places match these filters" + scope + "." : "Select at least one category to find detours.";
  const sample = total && free
    ? visible.length ? " One demo stop is available." : " See the category counts below. The matching stops are available with Premium."
    : "";
  const source = state.baseRoute?.savedExample ? "Saved walking route. " : "";
  previewStatus.textContent = source + status + sample;
  const counts = new Map();
  for (const place of state.matches) counts.set(place.category, (counts.get(place.category) || 0) + 1);
  const chips = [...counts.keys()].sort((a,b) => counts.get(b) - counts.get(a) ||
    (CATEGORY_LABELS[a] || a).localeCompare(CATEGORY_LABELS[b] || b)).map(category => {
    const chip = document.createElement("li");
    chip.textContent = (CATEGORY_LABELS[category] || category) + " " + counts.get(category);
    return chip;
  });
  previewCategories.replaceChildren(...chips);
  previewCategories.hidden = !chips.length;
  previewLink.hidden = !visible.length;
  previewLink.textContent = free ? "View the demo stop" : "View detours";
  previewWiden.hidden = Boolean(total || !selectedCategory || state.corridor === 500);
  const lockedCount = total - visible.length;
  premiumCallout.hidden = !free || lockedCount === 0;
  premium.resultGate(premiumCallout, lockedCount, "Unlock all the matching stops along this walking route.", () => previewTitle.focus());
}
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
  const visible = demoPlaces();
  renderPreview(visible);`);
  app = replace(app, 'el.results_list.replaceChildren(...state.matches.map(card));el.results_section.hidden=false;',
    `el.results_list.replaceChildren(...visible.map(card));el.results_section.hidden=false;
  if (!visible.length) {
    const note = document.createElement("p");
    note.textContent = state.matches.length
      ? "Matching stops are locked. See the category counts and upgrade option above."
      : "There are no matching stops for these route filters.";
    el.results_list.append(note);
  }`);
  app = replace(app, '  for(const place of state.matches){\n    const selectedIndex', '  for(const place of visible){\n    const selectedIndex');
  // Use session storage so the private preview does not retain addresses or route stops after the tab closes.
  return app.replaceAll("localStorage.", "sessionStorage.");
}
