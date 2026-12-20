// Only allow known London Advanced tools as account return destinations.
export function accountReturnTarget(locale, query) {
  const directory = locale === "it" ? "/it/cucine-del-mondo/" : "/world-cuisines/";
  const venueId = query.get("venue") ?? "";
  const fromDepartureDesk = query.get("from") === "departure-desk";
  const fromVenue = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(venueId);
  const fromDirectory = !fromDepartureDesk && (fromVenue || query.get("from") === "world-cuisines");
  const returnTo = fromDepartureDesk
    ? (locale === "it" ? "/it/strumenti/tabelloni-partenze/" : "/departure-desk/")
    : fromVenue ? `${directory}?venue=${venueId}` : fromDirectory ? directory : locale === "it" ? "/it/" : "/";
  return { directory, returnTo, fromDepartureDesk, fromDirectory, resumeTool: fromDepartureDesk || fromVenue };
}
