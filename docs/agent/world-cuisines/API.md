# World Cuisines API boundaries

The catalogue has stable text identifiers for physical venue branches. The shared member identifier is the UUID assigned by Supabase Auth. Accounts remain useful outside World Cuisines. The browser uses same-origin Worker routes. The Worker derives the current member from the Auth session and verifies Paolo's Studio identity independently for owner operations.

| Surface | Planned API | Data and permissions |
| --- | --- | --- |
| Catalogue | `GET /data/world-cuisines/catalogue.json` | Public static branch metadata, price evidence and postcode coordinates. Available independently of Auth and review services. |
| Public review display | `GET /api/world-cuisines/venues/{venue}/reviews` | Paginated approved revision, public byline, five scores, visit month, publication time and venue-wide aggregate. No account ID, email or pending text. |
| Review reports | `POST /api/world-cuisines/reports` | Category, description and optional reply address, with abuse protection and opaque receipt. No report contents returned publicly. |
| Member session and settings | `/api/account/*` | Verification, sign-in, recovery, session refresh, profile management, verified email changes and data requests. Session cookies and responses scoped to this site. |
| Member reviews | `/api/account/reviews` and `/api/account/reviews/{venue}` | Verified member's own records. Submission, revision, withdrawal and appeal. Ownership based on authenticated UUID. |
| Moderation and account support | `/studio/world-cuisines/api/*` | Sole owner only. Pending revision queue, decisions, reports, appeals, account suspension and intake controls. Restrict contact details to account support. |

Mutation retries carry an operation ID. Review decisions bind to a specific pending revision. Approval replaces the visible revision and its scores in one transaction. Withdrawal and closure remove public visibility as part of the database transition. Private results and sensitive actions use `Cache-Control: no-store`. User-facing errors use stable codes suitable for both languages. Endpoint and payload tests will be added with their implementations.

## Owner moderation email alerts

A database trigger records each newly pending review revision in a private, RLS-enabled outbox. The production Worker attempts delivery after a successful review submission; its existing 15-minute maintenance schedule retries eligible jobs, using a lease and bounded retry delay. Replaying a submission does not enqueue a second alert; superseded or resolved revisions are skipped. The fixed recipient is `info@londonadvanced.com` and the sender is `notifications@alerts.londonadvanced.com`. Alerts contain only a restaurant reference and a link to the protected moderation queue, not member information or review text. Email delivery is at-least-once: a provider acceptance followed by a failed bookkeeping write may result in a duplicate. The Worker sends only on the production origin and uses the existing Cloudflare email and Supabase server bindings. The sender subdomain must be ready and the recipient verified before rollout. Incoming Zoho email is independent of the sending subdomain.
