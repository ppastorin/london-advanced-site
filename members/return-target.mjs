// Only allow known London Advanced tools as account return destinations.
export function accountReturnTarget(locale, query) {
  const directory = locale === "it" ? "/it/cucine-del-mondo/" : "/world-cuisines/";
  const venueId = query.get("venue") ?? "";
  const fromDepartureDesk = query.get("from") === "departure-desk";
  const returnTo = fromDepartureDesk
    ? (locale === "it" ? "/it/strumenti/tabelloni-partenze/" : "/departure-desk/")
    : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(venueId) ? `${directory}?venue=${venueId}` : directory;
  return { directory, returnTo, fromDepartureDesk };
}
