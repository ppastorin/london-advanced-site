const venueId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const venuePlaces = venue => [...venue.country.split(" / "), ...(venue.relatedPlaces ?? [])];
const numericPrice = text => {
  const price = Number(text);
  return Number.isFinite(price) && price > 0 ? price : null;
};
export const mealPrice = venue => numericPrice(venue.total || venue.legacyHigh);

const normalise = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export function matchesVenues(catalogue, filter, localise = value => value) {
  const terms = normalise(filter.search ?? "").trim().split(/\s+/).filter(Boolean);
  const results = catalogue.filter(venue => {
    const places = venuePlaces(venue);
    const price = mealPrice(venue);
    if ((filter.continent && venue.continent !== filter.continent) ||
        (filter.place && !places.includes(filter.place)) ||
        (filter.area && venue.area !== filter.area) ||
        (filter.menuOnly && !venue.total) ||
        (filter.budget != null && (price == null || price > filter.budget))) return false;
    if (!terms.length) return true;
    const geographicNames = [...places, venue.cuisineRegion, venue.area];
    const searchable = normalise([
      venue.name, ...geographicNames, ...geographicNames.map(localise), ...(venue.tags ?? []),
      venue.venueType, venue.address, venue.station, venue.dishes
    ].join(" "));
    return terms.every(term => searchable.includes(term));
  });
  const compareName = (a, b) => a.name.localeCompare(b.name, filter.locale ?? "en-GB");
  if (filter.order === "name") results.sort(compareName);
  if (filter.order === "price") {
    results.sort((a, b) => (mealPrice(a) ?? Infinity) - (mealPrice(b) ?? Infinity) || compareName(a, b));
  }
  return results;
}

export function externalLink(value) {
  try {
    const link = new URL(value);
    if (["https:", "http:"].includes(link.protocol) && !link.username && !link.password) return link.href;
  } catch { /* Some older records have no website. */ }
  return "";
}

export function publicCatalogue(catalogue) {
  if (!Array.isArray(catalogue) || !catalogue.length) throw new Error("World Cuisines catalogue is empty.");
  const ids = new Set();
  return catalogue.map(row => {
    const { id, name, country, continent, area, address, coordinates } = row;
    if (typeof id !== "string" || !venueId.test(id) || ids.has(id)) throw new Error(`Duplicate or invalid venue ID: ${id}`);
    ids.add(id);
    if (![name, country, continent, area, address].every(value => typeof value === "string" && value.trim())) {
      throw new Error(`Incomplete catalogue entry: ${id}`);
    }
    if (!Array.isArray(coordinates) || coordinates.length !== 2 || !coordinates.every(Number.isFinite) ||
        coordinates[0] < 51.2 || coordinates[0] > 51.8 || coordinates[1] < -0.7 || coordinates[1] > 0.4) {
      throw new Error(`Invalid London postcode coordinates: ${id}`);
    }
    const { cuisineRegion, dishes = "", main, starter, station, zone, venueType, priceDate, legacyLow,
      legacyHigh, total, mainPrice, starterPrice, relatedPlaces = [], tags = [] } = row;
    return {
      id, name, country, continent, area, address, coordinates, cuisineRegion, relatedPlaces, tags,
      dishes, main, starter, station, zone, venueType, priceDate,
      legacyLow, legacyHigh, total, mainPrice, starterPrice,
      website: externalLink(row.website), map: externalLink(row.map),
      priceSources: (row.priceSource ?? "").split(" | ").map(externalLink).filter(Boolean),
      priceEvidence: /delivery|takeaway/i.test(row.confidence) ? "delivery" :
        /order menu/i.test(row.confidence) ? "order" : "",
    };
  });
}
