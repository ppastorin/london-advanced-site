export function prepareCatalogue(input) {
  const catalogue = structuredClone(input);
  const errors = [];
  const destinationIds = new Set();
  for (const [kind, places] of [["destination", catalogue.destinations], ["place", catalogue.pois]]) {
    const allIds = new Set();
    if (!Array.isArray(places)) throw new Error(`Missing ${kind} list`);
    for (const place of places) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(place.id) || allIds.has(place.id)) errors.push(`Invalid or duplicate ID: ${place.id}`);
      allIds.add(place.id);
      if (kind === "destination") destinationIds.add(place.id);
      if (!place.name?.trim()) errors.push(`Missing name: ${place.id}`);
      try {
        const url = new URL(place.website);
        if (url.protocol !== "https:" || url.username || url.password) throw new Error();
      } catch { errors.push(`Invalid visitor link: ${place.id}`); }
      if (!Array.isArray(place.point) || place.point.length !== 2 ||
          !place.point.every(Number.isFinite) || place.point[0] < -8.7 || place.point[0] > 2.5 ||
          place.point[1] < 49.5 || place.point[1] > 61) errors.push(`Invalid longitude/latitude: ${place.id}`);
      if (!place.themes?.length || place.themes.some(theme => !catalogue.themes.includes(theme))) errors.push(`Invalid categories: ${place.id}`);
      if (kind === "destination" && !["review", "configured"].includes(place.access?.status)) errors.push(`Invalid access status: ${place.id}`);
    }
  }
  for (const poi of catalogue.pois) if (!destinationIds.has(poi.destination)) errors.push(`Unknown destination for ${poi.id}`);
  const trips = new Set();
  for (const trip of catalogue.trips) {
    if (trips.has(trip.id) || !trip.visits?.length || trip.visits.some(id => !destinationIds.has(id))) errors.push(`Invalid trip: ${trip.id}`);
    trips.add(trip.id);
  }
  if (errors.length) throw new Error(errors.join("\n"));
  const visited = new Set(catalogue.trips.flatMap(trip => trip.visits));
  for (const destination of catalogue.destinations) {
    if (!visited.has(destination.id) && !trips.has(destination.id)) catalogue.trips.push({id: destination.id, visits: [destination.id]});
  }
  return catalogue;
}
