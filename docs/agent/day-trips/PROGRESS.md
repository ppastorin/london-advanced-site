# Day trips from London MVP

## Scope and design

The attached My Maps export contains 105 data rows. The catalogue retains every source row, merges the two Hatfield House pins and normalises the map into 89 destinations or geographic areas and 53 sights. A sight can belong to a destination without being reachable from its station in the time shown. The catalogue keeps 33 destinations with public transport access still to review.

The primary filter is a cumulative one-way time budget of 60, 120 or 180 minutes. Results are shown in mutually exclusive bands for the selected date and eligible London terminal. A weekday means the next occurrence inside the snapshot. The morning window is 08:00–11:00, with arrival by 13:30. Scheduled connection time counts from terminal departure to destination arrival. The start and end of the full day are separate from that budget. Overnight returns are excluded. The return leaves at or after 15:00 and arrives by 23:30, with at least three hours between the destination arrival and the return departure. A group itinerary has its own minimum time for each visit. The example makes a train journey between Eynsford and Shoreham, with 75 and 105 minutes respectively.

The search picks one fastest qualifying plan per terminal and bus/rail choice. It searches direct trains and curated connections, including two changes on the Camber route. It applies station interchange minima with an eight-minute floor, a twelve-minute floor where buses are involved, and a 100-minute maximum wait for an interchange. It handles date exceptions in the rail feed. It ranks by outward time, then number of legs and arrival time. Returns from the same London terminal are favoured operationally by requiring the same terminal at both ends. Opening times, walking from stops to individual sights, fare and live disruptions remain separate. Rail links open National Rail at the date, stations and nearest preceding quarter-hour. Bus links use the operator. The embedded map is a schematic of outward and village legs through scheduled calling points.

## Catalogue and timetable

| Entity | Key and relationships | How to extend it |
| --- | --- | --- |
| Destination | Stable ID, name, coordinates, themes, access status and original row references | Add editorial names, regional hierarchy and translated summaries. Put alternative gateways in a destination-to-stop table when needed. |
| Point of interest | Stable ID and destination ID, independent coordinates and theme tags | Add bilingual descriptions, official site, opening exceptions, admission and photos. Keep transport access and local walk separate. |
| Theme | Stable key with translated label in the interface. Destinations and sights can each use several keys. | Use many-to-many join tables if migrating to SQL. |
| Trip | Stable ID and ordered destination IDs, optional translated title and visit durations | Use a trip-to-destination row with a sequence number per visit. Editor-curated combinations can use an open-jaw return once supported. |
| Stop | CRS for rail, NaPTAN for canonical stop identity, and display coordinates. Bus stop records can store separate return NaPTAN IDs. | Use a provider identifier crosswalk if integrating multiple feeds. |
| Transport snapshot | Immutable source release, SHA-256, coverage dates and daily profile IDs | Replace the scheduled snapshot independently from editorial content. Preserve source, age and coverage on any future live plan. |

Catalogue data lives in `content/day-trips/catalogue.json`. Source rows are numbered from the first record after the CSV header. The production-sized database can migrate destinations, sights, theme joins and trip visits to D1 or another relational store without changing public identifiers. The MVP uses versioned JSON because the catalogue is small and readers make no writes. Keep the transport planner independent of that editorial store.

A timetable profile maps trip IDs to options. An option is three lists of leg IDs ordered outward, local, return. A leg stores origin stop ID, destination stop ID, departure minutes, arrival minutes, mode, operator and intermediate calling stop IDs. Dates with identical plans share a profile. Times use Europe/London service-local time. Train legs include rail replacement buses when the feed identifies them. The Train only control excludes all bus legs in both directions.

### Sources and refresh

- [GB Transit rail snapshot, 30 November 2026](https://github.com/planarnetwork/gb-transit/releases/tag/feed-2026-11-30), sourced from Rail Delivery Group timetable data and enriched from National Rail Enquiries and Department for Transport NaPTAN. Review the [feed attributions and licensing](https://planarnetwork.github.io/gb-transit/feeds/using-this-data/#sources-and-licences) for public use.
- [Salisbury Reds winter timetable](https://www.thestonehengetour.info/bus-timetable/) and [Camber route 100 operator timetable via Bus Open Data](https://bustimes.org/services/100-conquest-hospital-rye-lydd-new-romney). The Camber records are date-specific from 1 to 13 December. Stonehenge uses a published recurring winter pattern and excludes dates around Christmas, New Year and the winter solstice pending service confirmation.
- [Natural Earth 1:50m country outlines](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson), rounded and limited to the map region. Base map is self-hosted.

Get the pinned `gtfs-national-rail-only.zip` release asset and regenerate from the repository root:

```sh
python3 scripts/build-day-trips-timetable.py /path/to/gtfs-national-rail-only.zip \
  --release https://github.com/planarnetwork/gb-transit/releases/tag/feed-2026-11-30 \
  --from 2026-12-01
npm test
```

Regression assertions for the reference snapshot need deliberate updates when advancing its date. If a later date has no snapshot, the tool shows expiry. The repo holds derived, time-windowed journeys and no raw feed archive.

## Feasibility decision

- **For launch, use a curated catalogue with refreshed scheduled journeys.** The useful differentiator is confidence that a day out works, including the return and the right station. An editorial list of fastest trains would be easy to publish but would give misleading weekend and rural results.
- **If rural completeness is the priority, use a multimodal router.** Pilot a hosted routing API for combined rail and bus on a representative set of villages, then measure coverage, update latency, data rights and operating cost. The alternative is to combine rail GTFS, the [DfT Bus Open Data Service](https://www.gov.uk/guidance/find-and-use-bus-open-data) and pedestrian paths in OpenTripPlanner. That offers more control and requires maintaining a routing service and feed ingestion.
- **If ticket certainty is the priority, evaluate [National Rail OJP](https://www.nationalrail.co.uk/developers/online-journey-planner-data-feeds/).** It can add real-time rail routes, fares and availability under the provider’s terms. Local buses would still need a separate integration.

The branch generates English and Italian review routes with noindex and no main-menu or search entry. Existing navigation and deployment configuration are reused.

## Second preview

The review flow starts with duration and theme, with date, weekday, terminal and transport under optional filters. Selecting a destination opens a dedicated journey view with OpenStreetMap pins for the stations, exact bus stops and places to visit. The timetable panel provides dated National Rail links and operator or stop timetable links for each direction. Back to results restores the selection filters and focus. The original CSV catalogue remains in the repository, including locations with no qualifying itinerary.

Twenty-three additional rail-to-bus corridors were built from the 27 November 2026 [DfT Bus Open Data GTFS releases](https://findtransportdata.dft.gov.uk/dataset/bus-open-data---download-all-timetable-data--18335fb19c4) for South East, East Anglia and South West England. The corridor records store source feed, operator, service number, NaPTAN boarding/alighting stops in both directions, dates including GTFS exceptions, and a transfer allowance between the station and bus stop. The two original bus corridors retain their original sources. Additional bus records in `content/day-trips/buses.json` use explicit groups of dates sharing a schedule. The compact stop pair in the eighth leg field, when present, points to the two actual boarding/alighting stops for the scheduled service. The first two leg fields still carry the logical endpoints used to evaluate connections.

The expanded snapshot yields 77 searchable destinations plus the Eynsford–Shoreham combination on at least one day, up from 56 destinations plus the same combination. Twelve destinations have no qualifying plan within the checked date window. The source records are available for future research while results show trips supported on the chosen day. The host build contains no full transit feeds.
