# Premium access prototype

Iteration 1 uses the existing English tools and public datasets in an isolated preview. The simulated state is shared across the three tools for the lifetime of the browser tab. Both products represent the same future `TOOLS_FULL` entitlement. Free and expired access show the same demo tools.

| Tool | Free demo | Simulated premium |
| --- | --- | --- |
| Bookshops | First 12 matching shops on the map and in the list, with existing filters | All matching shops with the same filters |
| Markets Calendar | Single-date calendar, monthly list, this-weekend shortcut and filters | Custom start and end dates |
| Day Trips | One- and two-hour journeys with the existing filters and details | Three-hour journeys |

Run `npm ci`, `npm run build` and `node scripts/build-premium-preview.mjs /absolute/separate/dist` from the repository root. Serve that separate output over HTTP. The production build does not load the preview controls. Bookshop text search uses nearby stations, names and addresses from the snapshot. Calendar and timetable coverage come from the build's public datasets.
