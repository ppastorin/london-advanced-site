# Premium access prototype

Iteration 1 is an English-only private sandbox. Free and Expired share the same demo access. Both simulated plans use the same future `TOOLS_FULL` entitlement. The browser tab holds the mock state.

| Tool | Free demo | Simulated premium |
| --- | --- | --- |
| Bookshops and Charity Shops | One matching demo shop, approximate map areas and full match counts | All matches and exact pins |
| Markets Calendar | Full date-range controls, daily counts and one matching demo listing | All listings with existing pagination |
| Day Trips | Up to two matching demo trips in each of the one-, two- and three-hour bands | All matching trips |
| Smart Navigator | Walking route, category counts and anonymous map dots for all matching stops | Full discovery and itinerary tools |
| London by Mood | One matching demo place | The regular ranked results |
| Loo Finder, Dashboard, Escape the Crowds and Travel Fare Calculator | Existing access with a prompt for the other tools | Same tool access |

Smart Navigator shows route and category counts directly below its route controls, including when every matching stop is locked. The Waterloo to St Paul’s example uses an attributed openrouteservice walking route verified on 8 December 2026. Loading the example does not require the live routing API. Custom walks still use live routing. Smart Navigator keeps stop details and the detour list behind the upgrade prompt. Other tools use fixed sample sets. Source catalogues are public preview data. Server-side entitlement enforcement belongs to the next approved implementation phase.

## Rebuild

1. Run `npm ci` and `npm run build` in the main site checkout.
2. Check out `ppastorin/london-by-mood` at `309f2a237c4ea053523b77cf65697110fea1827a`. Export a public snapshot from `https://london-by-mood.ppastorin.workers.dev/api/pois?limit=2000`.
3. Run `node scripts/build-premium-preview.mjs /absolute/sandbox-output /absolute/mood-checkout /absolute/places-snapshot.json /absolute/private-host-manifest.json`. The Worker manifest contains the private sandbox project ID. Package the resulting `dist/server/index.js` with `dist/.openai/hosting.json` for the sandbox host.

The private preview Worker forwards specific geocoding, route calculation and bike availability requests to the existing public services. It serves the build's public place, market and timetable snapshots. It sends no browser cookies or authorisation headers upstream. Dashboard and Escape the Crowds retain their existing embeds.

## Stripe Sandbox membership

The private preview serves `/membership/` when its hosting manifest declares `"d1": "DB"`. Apply the schema from `prototypes/premium-access/billing/drizzle` when packaging it. D1 records checkout attempts and temporary overrides; hosted identity determines which records can be read or edited. A temporary Premium or Free grant has priority until it expires or is cleared. The grant controls act on the signed-in owner's sandbox membership.

The Sandbox catalogue has a £9.99 one-off 30-day pass and a £39.99 one-off annual pass. Annual access ends on the calendar anniversary of successful payment, with 29 February clamped to 28 February when necessary. The Checkout code sends test credentials only, verifies the returned mode and price, and derives entitlements from verified Stripe objects. Stripe Tax and Managed Payments are disabled per test session. Billing status reconciles with Stripe on read. Historical recurring test checkout remains readable via the legacy annual price binding. UI preview status remains separate from production access enforcement.

Required runtime configuration: `STRIPE_SANDBOX_KEY` (secret), `STRIPE_SANDBOX_PASS_PRICE`, `STRIPE_SANDBOX_ANNUAL_PRICE`, and optionally `STRIPE_SANDBOX_LEGACY_ANNUAL_PRICE` for historical testing. No secret belongs in the source repository or build. Run `node --test prototypes/premium-access/billing/worker.test.mjs` on a Node version with built-in SQLite support.

Expiry reminder delivery is a separate scheduled-email task. The current owner-private preview remains authenticated. Status reads recheck Stripe directly, including when the buyer skips the return page.

The owner-private hosted demo can connect a restricted test key through `/membership/`. The runtime secret `BILLING_SANDBOX_WRAPPING_KEY` holds the AES-GCM wrapping key. D1 holds a random IV and ciphertext scoped to the signed-in membership. The key is verified against both Sandbox prices, never returned to the browser and never written to source or logs.

The membership page now blocks a second Explorer purchase while an existing plan is active or billing is unresolved. A per-membership D1 lock serialises checkout requests across both plans. Existing Sandbox purchases remain in Stripe. The optional newsletter preference defaults to off and is saved only in the sandbox; the live list is untouched. The Membership Sandbox links to the Stripe subscriptions, customers and payments dashboards. The next implementation phase for public accounts should use managed authentication with verified email, password reset and a stable app member identifier mapped to one Stripe Customer. Account access, Stripe billing and newsletter consent have separate state.

The private preview now has a member profile and an owner-only member overview. The profile uses the platform-authenticated email and stores a user-supplied display name. The admin API checks the authenticated owner email against the deployment's protected `BILLING_SANDBOX_ADMIN_EMAIL` setting and pages through profiles, recorded checkout attempts, overrides and newsletter preferences. Stripe checkout data is read on demand; complete history remains in Stripe. The existing preview uses managed ChatGPT sign-in. Public registration, password reset and email verification require a dedicated test identity project and a public registration surface. Newsletter membership here still records preference only.

## Independent London Advanced account sandbox

The owner-private preview includes an independent account route at `/account/`. With a connected sandbox identity project, the membership page requires a verified London Advanced sign-in before displaying plans or starting checkout. Email is the sign-in identifier. The account screen supports email-link signup, password changes and reset by email link. Sign-in uses a short-lived secure session cookie. The membership screen displays the active plan and access end in London time, and retains the display name and optional sandbox newsletter preference.

Membership keys derive from the verified identity provider's user ID. Existing private-preview Stripe records remain in the owner overview under their original identities. New customer accounts begin on Free. This English-only increment uses the existing private host and Stripe Sandbox. When identity configuration is absent, the prior owner test flow remains available.

## Customer portal and owner dashboard

The private sandbox root and `/tools/` are the customer entry points. They present the tool catalogue, Explorer offers and London Advanced sign-in. `/membership/` presents access and expiry, checkout and payment history, account settings and newsletter preference. The portal and dashboard are English-only in this iteration.

The owner dashboard is `/admin/` and the older `/membership/admin/` URL redirects there. The Worker requires the authenticated host owner for both admin pages and member records. Members and Payments show the records on the current page with refresh, search and status filters. Stripe remains the source for a complete payment history and refund operations. The two-minute expiry test is available under `/admin/test/` and uses the London Advanced test member signed in within the same browser. The preview retains its private hosting gate.

### Invitation pilot MVP

- Approved homepage layout on the pilot origin. Existing public editorial, guide and language links go to London Advanced production. Customer account, billing and all ten tools stay on the pilot.
- The Worker serves redacted previews on protected dataset routes. Full data requires a verified account and active entitlement. Eligibility is reconciled directly with Stripe; repeat use and direct data requests are covered in QA.
- The owner can manage complimentary and Free overrides, record Facebook join/removal, search members, inspect payment references and export displayed records. The owner dashboard links to the test and support handbook. Facebook approval is simulated.
- The invite-only host policy is preserved. Stripe testing uses the existing encrypted test credential or a replacement entered in the owner dashboard. The sandbox only accepts test keys, validated one-off GBP prices and test Checkout sessions.
