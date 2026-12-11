import vm from "node:vm";
import {readFile, mkdir, writeFile} from "node:fs/promises";
import path from "node:path";

export async function writeDemoData(output, prototype) {
  const {window:{laPreviewSamples:samples}} = vm.runInNewContext(
    (await readFile(path.join(prototype, "samples.js"), "utf8")) + "\n({window})", {window:{}});
  const read = async file => JSON.parse(await readFile(path.join(output, file), "utf8"));
  const write = async (file, data) => {
    const target = path.join(output, "internal-preview", file);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, JSON.stringify(data));
  };
  const cell = (coordinate, width) => (Math.floor(coordinate / width) + 0.5) * width;

  for (const [name, scope, keys] of [
    ["bookshops", "bookshops", ["type", "type_tags", "specialism_tags", "feature_tags"]],
    ["charity-shops", "charity", ["organization", "subtype"]]
  ]) {
    const file = `data/${name}.json`;
    const full = await read(file);
    const shops = full.shops.map((shop, index) => {
      if (samples[scope].has(shop.id)) return shop;
      return {id:`preview-${index}`, name:"", lat:cell(shop.lat, .018), lon:cell(shop.lon, .029),
        ...Object.fromEntries(keys.map(key => [key, shop[key]]))};
    });
    await write(file, {...full, shops});
  }

  const marketsFile = "data/markets.json";
  const marketFeed = await read(marketsFile);
  const rule = item => Object.fromEntries(Object.entries(item).filter(([key]) =>
    ["from","until","days","nth","excludeMonths","excludeDates"].includes(key)));
  const markets = marketFeed.markets.map((market, index) => samples.markets.has(market.id) ? market : ({
    id:`preview-${index}`, name:"", area:market.area, venue:market.area, category:market.category, description:{en:"",it:""},
    recurrence: market.recurrence && rule(market.recurrence),
    recurrences: market.recurrences?.map(rule),
    dates: market.dates?.map(({date}) => ({date}))
  }));
  await write(marketsFile, {...marketFeed, markets});

  const placesFile = "data/premium-places.json";
  const placeFeed = await read(placesFile);
  const rankFields = ["category","collections","moods","touristIntensity","timeAffinity","bestTime","weatherFit","visitMode","reviewed","confidence","status"];
  const anonymizePlace = (place, index) => ({
    id:`preview-${index}`, name:"", lat:cell(place.lat,.001), lon:cell(place.lon,.001),
    ...Object.fromEntries(rankFields.map(key => [key, place[key]]))
  });
  const places = placeFeed.places.map((place, index) => samples.places.has(place.id) ? place : anonymizePlace(place,index));
  await write(placesFile, {...placeFeed, places});
  await write("data/navigator-places.json", {...placeFeed, places:placeFeed.places.map(anonymizePlace)});

  const catalogueFile = "data/day-trips/catalogue.json";
  const timetableFile = "data/day-trips/timetable.json";
  const catalogue = await read(catalogueFile);
  const timetable = await read(timetableFile);
  const visibleTrips = catalogue.trips.filter(trip => samples.trips.has(trip.id));
  const visibleDestinations = new Set(visibleTrips.flatMap(trip => trip.visits));
  const destinationIds = new Map(catalogue.destinations.map(({id}, index) => [id, visibleDestinations.has(id) ? id : `preview-${index}`]));
  const visibleLegs = new Set(timetable.profiles.flatMap(profile =>
    visibleTrips.flatMap(({id}) => (profile[id] ?? []).flat(2))));
  const legs = timetable.legs.map((leg,index) => visibleLegs.has(index) ? leg :
    [timetable.terminals.some(([id]) => id === leg[0]) ? leg[0] : "preview", "preview", leg[2], leg[3], leg[4]]);
  const stops = new Set([...visibleLegs].flatMap(index => timetable.legs[index].slice(0,2)));
  const tripIds = new Map(catalogue.trips.map(({id}, index) => [id, samples.trips.has(id) ? id : `preview-${index}`]));
  await write(catalogueFile, {schemaVersion:catalogue.schemaVersion, themes:catalogue.themes,
    destinations:catalogue.destinations.map(place => visibleDestinations.has(place.id) ? place : ({id:destinationIds.get(place.id), themes:place.themes})),
    pois:catalogue.pois.map(place => visibleDestinations.has(place.destination) ? place :
      ({destination:destinationIds.get(place.destination), themes:place.themes})),
    trips:catalogue.trips.map(trip => ({id:tripIds.get(trip.id), visits:trip.visits.map(id => destinationIds.get(id))}))});
  await write(timetableFile, {...timetable, legs,
    stops:Object.fromEntries(Object.entries(timetable.stops).filter(([key]) => stops.has(key))),
    busProviders:Object.fromEntries(Object.entries(timetable.busProviders).filter(([key]) => stops.has(key))),
    profiles:timetable.profiles.map(profile => Object.fromEntries(Object.entries(profile)
      .filter(([id]) => tripIds.has(id)).map(([id, options]) => [tripIds.get(id), options])))});
}
