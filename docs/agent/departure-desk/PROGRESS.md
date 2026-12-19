# Departure Desk — development status

## Scope and acceptance

Owner approved the amber pixel-matrix designs, including a continuously right-to-left scrolling full rail calling-point ticker and 3/4/5 adjacent portrait concourse panels. Airport information is excluded. Working scope: tablet and PC, EN/IT, fixed live previews for one Tube platform (Baker Street, Bakerloo northbound), one rail platform (Clapham Junction 11) and one main rail station (Waterloo). Active registered London Advanced members may select boards. Signed-out, expired or suspended accounts must not access the protected catalogue or arbitrary boards through URL manipulation. No paid entitlement required. Public previews are independent of all personal configuration.

## Phase 1 — implemented in development

- Source: `departure-desk/` and `worker/departure-desk/` with generated EN `/departure-desk/` and IT `/it/strumenti/tabelloni-partenze/` pages. Pages are explicitly noindex and not yet linked in public navigation while in development.
- Build registration in `scripts/prerender.mjs`. No changes to Cloudflare settings, member database, production main or credentials.
- New Worker dispatch under existing `/api/account/departure-desk/` routing. Fixed public teasers (no query) are separate from protected `/catalogue` and `/board`. Existing `/api/account/session` implementation verifies membership server-side, including email verification and active profile. It propagates refreshed session cookies. All API responses use private no-store; only non-personal upstream snapshots may be cached edge-side.
- TfL Unified API dynamic Tube catalogue from stop mode and authoritative zones, includes overlapping zones 1–4, actual lines and direction-based arrivals. Cardinal platform label derived from live predictions when available. Tube line-status board retained as requested in original brief.
- National Rail JSON LDBWS 20220120 adapter. Full station departure request (120 rows / 120 minutes), platform filter before service details, complete calling groups, cancellations, unassigned platforms, and live platform labels. Explicitly unavailable without credentials, not synthetic live data.
- Official 18 London Terminals + Clapham Junction concourse whitelist. Separate platform catalogue initially uses the same 19 stations with manually enterable platform codes and live announced platform suggestions; `platform-catalogue.mjs` is intentionally prepared for the verified wider Greater London railway-station and physical-platform inventory. It is not complete yet. Never extrapolate platform numbers.
- Custom canvas LED glyphs; responsive screen with contained horizontal scrolling on very narrow screens; full screen; 3/4/5 panel selection; pause control, locally advancing countdown, clock, full calling-point ticker and pagination for long concourse calling lists. It is an independent simulation, not an official station display.
- No fabricated data on the live application. Registered account access is server enforced. Local simulated data appears only in test fixtures, not the live app.

## Sources

- TfL Unified API: https://api.tfl.gov.uk/ and https://tops.tfl.gov.uk/swagger/ui/index.html
- National Rail London Terminals official list: https://www.nationalrail.co.uk/travel-information/travelling-in-london/
- Darwin API: https://www.nationalrail.co.uk/developers/darwin-data-feeds/ and https://realtime.nationalrail.co.uk/LDBWS/docs/documentation.html and https://realtime.nationalrail.co.uk/LDBWS/static/ldbws.json
- National Rail knowledgebase station feed candidate: https://raildata.org.uk/dashboard/dataProduct/P-88ffe920-471c-4fd9-8e0d-95d5b9b7a257/overview

## Validation and release matrix

- Local narrow `node --test tests/departure-desk.test.mjs`: 10 passing checks covering fixed previews, direct URL bypass, suspended account, selected stations, valid zones/lines, direction and duplicates, complete split-service calling points, platform filtering across a large station window, unavailable credential state, bilingual generated pages/initial gate. Source syntax checked. New page generator ran locally to create generated assets.
- Full checkout blocked by Git transport SSL certificate problem in current environment. No reliable full `npm test` run, no PR/production merge. Local browser binary absent. Actual browser layout not approved: must validate 390×844, 768×1024, 1024×600, 1440×900 in EN/IT signed-out, authenticated, expired, feed unavailable, long calling lists, 3/4/5 panels and tablet full-screen. Check no page-level horizontal overflow and keyboard interaction. Verify changes with full build, exact-head CI and preview once environment is available.
- No live transport credential/test or deployed membership readback performed. Development implementation is not production-ready. Must not claim all London platform stations verified.
