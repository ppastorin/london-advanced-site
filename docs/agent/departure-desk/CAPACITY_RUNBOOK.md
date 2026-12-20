# Departure Desk capacity operations

## Architecture

Only Departure Desk traffic is protected by this release. The main Worker continues authenticating protected boards and processing the three fixed public teasers. A shared Cloudflare SQLite Durable Object per provider (rail and TfL) coordinates public snapshots and durable quota reservations. The two rail subscriptions are deliberately counted together. No user/identity data, cookies, tokens, private responses or transport URLs are written to the quota ledger. The local edge cache cannot extend a shared snapshot's absolute expiry; identical requests across data centres reuse the shared snapshot. The shared in-memory snapshot cache is size-bounded and may be evicted on runtime restart, but persisted quota counts and alert outbox survive restarts. A new upstream miss is blocked if the coordinator is unavailable.

Do not rename the Durable Object class or the deterministic names `departure-desk-rail-v1` and `departure-desk-tfl-v1`, delete its storage, or replace its namespace to reset a quota. Any future migration must preserve its counters.

## Provisional hard budgets

These are intentionally below the reference published Webservice limits, **not verified RDM JSON contractual quotas**. The aggregate rail minute burst and both UTC-day limits are additional application/infrastructure safeguards. Every network attempt counts, including failed requests. Rolling windows include the entire overlapping bucket (conservative approximation); the daily window resets at midnight UTC. Other tools, other API keys, preview Workers and non-Departure Desk API traffic are outside these counters.

| Window | Default cap | Optional environment variable |
|---|---:|---|
| National Rail, minute | 100 | LA_DD_RAIL_PER_MINUTE |
| National Rail, hour | 4,000 | LA_DD_RAIL_PER_HOUR |
| National Rail, UTC day | 50,000 | LA_DD_RAIL_PER_DAY |
| National Rail, rolling 28 days | 4,000,000 | LA_DD_RAIL_PER_28_DAYS |
| TfL, minute (keyed / anonymous) | 400 / 40 | LA_DD_TFL_PER_MINUTE |
| TfL, UTC day | 25,000 | LA_DD_TFL_PER_DAY |

Optional overrides can **lower** the respective ceiling with a positive whole number. A malformed or excessive override fails closed. Raising a ceiling requires a reviewed code change after checking the actual provider subscription, all other usage of the same key and Cloudflare account plan. The 28-day cap is additional protection; the default daily cap binds earlier. No billing plan change is required or authorised by this release. Cloudflare's own Workers/DO request, duration and SQLite read/write limits are independent.

Sources: [National Rail Darwin feeds](https://www.nationalrail.co.uk/developers/darwin-data-feeds/), [National Rail usage charges](https://assets.nationalrail.co.uk/e8xgegruud3g/3aKkEQ1sNtS25lD6o0fZdT/7cee7bcc2bed18c090ff6735e8b10e88/Usage_Charging_Document_v04-01.pdf), [TfL quota products](https://api-portal.tfl.gov.uk/products), [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Monitoring and alerts

The existing production 15-minute cron logs `departure_desk_usage` for each provider, with the used count, limit and percentage for each budget window; logs also include the cooldown and count of queued alerts. In Cloudflare Workers Observability filter by these event names:

- `departure_desk_quota_alert`: threshold crossed, 50%, 75%, 90% of the configured application budget;
- `departure_desk_alert_delivery_accepted` / `departure_desk_alert_delivery_failed`: Cloudflare email acceptance/failure (acceptance is not confirmation of inbox delivery);
- `departure_desk_coordinator_error` / `departure_desk_maintenance_error` / `departure_desk_maintenance_unavailable`: investigate the binding or storage.

Alerts go to the existing secret contact recipient using the existing secret sender and CONTACT_EMAIL. Thresholds are logged immediately; email delivery is attempted, with a persistent outbox and bounded retry backoff via the existing cron. Rolling-window levels reset below 40% (fixed UTC-day levels reset at midnight); email delivery may be at-least-once if a runtime failure occurs immediately after the email service accepts a send. No unauthenticated admin endpoint exposes the ledger.

If the limits are reached, existing fresh cache hits continue, while new provider misses return the existing data-unavailable/rate-limited state; callers must not circumvent this by making direct requests. Inspect usage, cache sharing and actual subscription allowances. Never force a production quota breach to test notifications. Local mocked email and SQLite restart tests run without API keys or real emails.

## Verification

Run the focused tests `node --test tests/departure-desk-capacity*.test.mjs`, full `npm test`, and the repository's existing GitHub/Cloudflare release gates. The runtime smoke test uses Miniflare's pinned local workerd compatibility date and completely intercepted mock provider traffic. The production compatibility date is unchanged.

After deployment verify the new Worker binding and SQLite namespace, retrieve the canonical public Departure Desk teaser response (one bounded request, no production stress test), verify unauthenticated arbitrary selections still return 401, and inspect live coordinator counters/logs when available. Do not claim real inbox delivery or actual RDM product-specific quota verification without evidence.
