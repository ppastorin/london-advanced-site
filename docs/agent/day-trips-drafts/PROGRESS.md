# December CSV destination publication

## Acceptance

- Resolve all 13 rows in import 825d18d0600519b51f41 to stable destinations, retaining original input and provenance.
- Supply checked categories, official visitor links, EN/IT summaries and explicitly labelled geographical distance.
- Generate dated rail/bus journeys and same-day returns; do not invent a qualifying journey for a destination beyond three hours.
- Explain station-to-site walks before the map in EN/IT. Keep the exact rail release URL out of public assets.
- Publish through PR #220, exact-head Site safety checks and merge-commit Cloudflare build; verify canonical live data and EN/IT journey views.

## Work

- Original batch: 13 incomplete discoveries, no public catalogue additions.
- Sources: official visitor/attraction sites; existing pinned rail archive; DfT South West GTFS 20261127_050651 for 882, 855, 376, 126 and 49. All bus calendar exceptions and direction-specific boarding stops preserved.
- Bibury needs two buses via Kemble and Cirencester; explicit access paths support that corridor.
- Brooklands, Ashridge and Ivinghoe use rail gateways with explicit additional walking distances and longer minimum visits.
- Distances are approximate straight-line kilometres from central London (51.5074, -0.1278), not asserted rail mileage.
- Added 13 destinations and 15 linked sights, with import row references separate from the original 105-row source.
- Also checked Stagecoach 51 via Swindon as an alternative to Kemble. Bibury and Cheddar have completed catalogue records but no qualifying plan in this snapshot; their eligibility metadata records the three-hour exclusion. The other 11 have dated qualifying itineraries.
- Local `npm test`: 253 passed, zero failed. Existing tests cover all plan stop references, transfer waits, return windows, bus exclusion, categories and private release URL stripping. Added batch completeness, rural journey and walking-time regression coverage.
- Local browser: EN and IT desktop at 1363×936; both inside 390×844 mobile frames (375px available content after scrollbars), with no horizontal overflow. Selected Ashridge / Brooklands; checked walking notes, distance, map, visitor links, back navigation. Exercised Wells for 12 December at the three-hour limit: Paddington 09:00 → Bristol 10:35; bus 376 10:48 → Wells 11:46; return 17:16 → Bristol 18:17 → Paddington 20:05. Screenshots visually checked.
- Official visitor link GET checks succeeded except Corinium Museum's server returned 403 to the executor; official museum and tourism search results independently confirm the URLs. No visitor links returned 404.
- Production checks pending: PR exact-head CI, merge commit Cloudflare build, live data equality and browser readback.

## UI matrix

EN /day-trips/ and IT /it/strumenti/gite-da-londra/; mobile 390×844 and desktop 1440×900; populated results, destination selection, rural bus connection, additional walking note, back to results. No shared CSS changes.
