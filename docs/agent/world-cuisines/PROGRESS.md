# World Cuisines release status

The public directory release is based on the 108-venue staging catalogue. Both languages have compact filters and clickable cards, a keyboard-accessible About dialog, crawlable metadata and reciprocal links with the food markets Journal article and calendar. The plain site search opens individual restaurant details using existing stable venue IDs.

Account registration, member submissions and Studio moderation are tracked separately in the World Cuisines staging stack. Public guide copy describes reviews as a future release. Explorer payments are a separate release.

## Free account and review rollout

- Paolo approved the English and Italian policies and selected the Premium Sandbox for pausing. Supabase confirmed the sandbox is inactive. A separate Free production project is healthy in London.
- Applied the reviewed five migrations and seeded all 108 live venue IDs. Production has zero member accounts and profiles. The approved terms version is 2026-12-13, the confirmed owner is bound in the database, and review intake is closed.
- Verified that anonymous and member callers cannot read private tables or invoke the Studio queue. Public callers retain access to the approved-only review projection.
- The release package includes the account pages and policies, review forms, owner-only Studio routes, a scheduled job handler and feature switches. Worker activation, production email, and hosted Auth and moderation acceptance remain open.
