export const LIMITS = [60, 120, 180];
export const STAGES = ["outward", "local", "return"];

export function londonToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({type, value}) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function availableDate(dates, from, weekday = "") {
  return dates.find(date => date >= from && (weekday === "" || new Date(date).getUTCDay() === Number(weekday)));
}

export function catalogueIndex(catalogue) {
  const destinations = new Map(catalogue.destinations.map(destination => [destination.id, destination]));
  const sights = new Map(catalogue.destinations.map(destination => [destination.id, []]));
  for (const poi of catalogue.pois) sights.get(poi.destination).push(poi);
  return catalogue.trips.map(trip => {
    const visits = trip.visits.map(id => destinations.get(id));
    const pois = trip.visits.flatMap(id => sights.get(id));
    const themes = [...new Set([...visits, ...pois].flatMap(place => place.themes))];
    return { ...trip, visits, pois, themes };
  });
}

export function minutesOf(legs) {
  return legs.at(-1)[3] - legs[0][2];
}

export function formatTime(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(part => String(part).padStart(2, "0")).join(":");
}

export function searchTrips(index, timetable, filters) {
  const profile = timetable.profiles[timetable.dates[filters.date]] ?? {};
  const matching = [];
  for (const trip of index) {
    if ((filters.villages && trip.visits.length < 2) ||
        (filters.theme && !trip.themes.includes(filters.theme))) continue;
    const eligible = (profile[trip.id] ?? []).map(option =>
      Object.fromEntries(STAGES.map((stage, i) => [stage, option[i].map(id => timetable.legs[id])]))
    ).filter(({outward, local, return: back}) =>
      (!filters.terminal || outward[0][0] === filters.terminal) &&
      minutesOf(outward) <= filters.minutes &&
      (!filters.railOnly || [...outward, ...local, ...back].every(leg => leg[4] === "rail"))
    );
    eligible.sort((a, b) => minutesOf(a.outward) - minutesOf(b.outward) ||
      a.outward.length - b.outward.length || a.outward.at(-1)[3] - b.outward.at(-1)[3]);
    if (!eligible.length) continue;
    const minutes = minutesOf(eligible[0].outward);
    matching.push({...trip, plan: eligible[0], minutes, band: LIMITS.find(limit => minutes <= limit)});
  }
  return matching.sort((a, b) => a.minutes - b.minutes || a.id.localeCompare(b.id));
}

export function transitLink(origin, destination) {
  const query = new URLSearchParams({
    api: "1", origin: [...origin.point].reverse().join(","),
    destination: [...destination.point].reverse().join(","), travelmode: "transit"
  });
  return `https://www.google.com/maps/dir/?${query}`;
}

export function railTicketLink(origin, destination, date, departure) {
  const [year, month, day] = date.split("-");
  const [leavingHour, leavingMin] = formatTime(Math.floor(departure / 15) * 15).split(":");
  const query = new URLSearchParams({
    type: "single", adults: "1", origin, destination, leavingType: "departing",
    leavingDate: day + month + year.slice(2), leavingHour, leavingMin
  });
  return `https://www.nationalrail.co.uk/journey-planner/?${query}`;
}
