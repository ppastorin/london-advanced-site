# World Cuisines release status

## Phase 1 acceptance

- Generated preview routes `/world-cuisines/` and `/it/cucine-del-mondo/` share London Advanced navigation and have reciprocal language links. The ordinary build clears preview routes and assets. Public menus and the sitemap exclude the preview.
- Preserve the 108 stable venue identifiers from the sandbox. The same filtering drives cards and map markers. Country or region, postal area, search aliases and inclusive maximum price compose. The price methodology and evidence are visible.
- Check English and Italian at 1440 × 900 and 390 × 844, with populated and empty results, keyboard access, opening/closing details, venue links and a working list if map tiles or map code are unavailable.
- Run narrow tests, full repository validation and the preview build. Push the complete change on a scoped branch.

## Delivery sequence

1. Bilingual catalogue and local/CI preview.
2. Production account and database foundation, with isolated staging credentials.
3. Member account screens and lifecycle, live transactional email in staging.
4. Review revisions, approved-only projection and sole-administrator Studio controls.
5. Staging acceptance, controlled pilot and production activation.

Free accounts and reviews ship together. The catalogue can be browsed without a session. Explorer payments are a separate release. Real membership and moderation data belong in the configured database.

## Phase 1 verification

- Both the default and preview builds passed all 260 site tests. The default build removed the catalogue routes, map assets and menu links after a preview build.
- Chromium checks passed in English and Italian at 1440 × 900 and 390 × 844. Covered filtered results, the 18 Philippine venues, slider and reset, map keyboard selection, dialog focus, direct venue links and the list when the map script failed. The tests supplied local tile fixtures.
- The hosted review preview and the public release remain separate. This change is gated by the existing draft-preview build command.

## Phase 2 verification

- The separate Supabase staging project is in the London region. Applied both versioned migrations and seeded exactly 108 venue IDs from the reviewed catalogue. Member and review tables started empty. Intake, terms activation and owner binding are closed or unset.
- Private tables have no direct grants or RLS policies for API callers. Explicitly granted API functions return the caller's profile or reviews, the approved public projection, or service-only operations. Signed-out member sessions fail database authorization even before the JWT expires.
- Database acceptance covers verification, terms, retries, a second member seeing only their own records, owner-only decisions, stale decisions, pending edits retaining the approved review and withdrawal or account closure removing public scores. Tests use fictional users. SMTP, signed-in Worker journeys and the Studio interface require later increments.

## Phase 3 verification

- Bilingual account pages and Worker endpoints cover registration, deliberate email-code verification, sign-in, sign-out-all, recovery, editable profile, password and email changes, and export or closure requests. Sensitive writes require same-origin JSON and recent password confirmation. Auth tokens are kept in encrypted, host-scoped HTTP-only cookies. The default build and Worker configuration keep accounts closed.
- Local API and browser tests used Auth fixtures. The browser flows passed at 1440 × 900 and 390 × 844 in both languages, including a return to the selected venue. Real SMTP and Auth tests still need the staged Worker, sender and Turnstile configuration. Account export delivery and the closure job runner follow with Studio.
- Production remains on the Free plan. Choosing which existing project to pause belongs after staging acceptance.

## Phase 4 verification

- The draft build adds approved-only reviews, a bilingual member review form, My Reviews, reports and reconsideration requests. Published scores derive from the approved revision. Reports remain available when submission intake is paused.
- Preview Studio has queues for pending and published reviews, reports, reconsideration, members, data requests and decision history. The Worker requires the expected Access application and the single configured owner's signed identity before forwarding an operation. Staging still has its owner binding unset and intake closed.
- The moderation migration is applied on the separate staging database. Database and HTTP tests passed. Chromium checks with fixtures covered approved display and submission in both languages, plus mobile Studio approval and report queues.

## Phase 5 verification

- Staging Supabase has the closure and notification job migration. The confirmed Studio email is bound as the single database owner. Intake remains closed with no member records or reviews. The Worker environment still needs the corresponding Cloudflare Access policy and secrets.
- Account processing covers a leased closure with retry and a Studio-visible failure state, and owner-audited export preparation and completion. Notifications are delivered through a dedicated test inbox in staging. Both job types default off.
- A dedicated World Cuisines staging build excludes unrelated editorial drafts. The public catalogue build is an explicit later activation. Authentication, mail delivery, backup and restoration rehearsals, and a controlled pilot remain part of staging acceptance.
- Published bylines come from the reviewed submission. A subsequent profile change cannot change a published byline before another approval. Studio also identifies matching recent review text for the moderator to assess.
- The bilingual policy draft is available for owner review. Retention promises and processor details require approval and a restore rehearsal before activation.

## Hosted branch preview

- The existing GitHub integration creates a Cloudflare preview for the staging branch. The earlier preview built the ordinary package and omitted the catalogue pages. The staging branch now selects the unindexed staging assets using the Workers Builds branch environment. Account and Studio API access continue to require the dedicated staging configuration.

- The bilingual guide introduction explains the research-based neighbourhood selection and invites first-hand reviews. The About section explains regional exceptions, rating and budget criteria, registration and moderation.
