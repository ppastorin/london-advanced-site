# Account staging configuration

The draft build renders `/account/` and `/it/account/`. The default build removes both pages and their assets. The account Worker responds only on its configured origin while `LA_MEMBER_ENABLED` is `true`. Enable `LA_MEMBER_REGISTRATION` only during the controlled signup tests, with the test project's credentials and policies.

| Configuration | Staging value or source |
| --- | --- |
| `LA_MEMBER_ORIGIN` | Exact dedicated HTTPS staging origin, with no trailing slash. |
| `LA_SUPABASE_URL` and `LA_SUPABASE_PUBLISHABLE_KEY` | The London Advanced Staging project API URL and publishable key. |
| `LA_SUPABASE_SECRET_KEY` | Staging-only Worker secret. Used for sensitive requests after password reauthentication. Never put it in build output. |
| `LA_MEMBER_SESSION_KEY` | Separate 32-byte Worker secret encoded as unpadded base64url. Rotate on an intentional sign-out of existing browser sessions. |
| `LA_MEMBER_TERMS_VERSION` | Exact version in `la_private.release_settings.terms_version`. Use a staging test version until policy approval. |
| `LA_MEMBER_TURNSTILE_SITE_KEY` | Staging widget for the configured hostname. Configure the corresponding Turnstile secret in Supabase Auth. |

## Auth email

Enable email confirmation and secure email change in Supabase Auth. Use short-lived email codes. Set Site URL to the exact account site's origin, with only environment-specific auth redirects on the allowlist. Configure a staging Mailtrap test inbox before you turn on staging registration, and a verified transactional sender for production delivery. The support address is `info@londonadvanced.com`. Set provider tracking off for account messages.

Use the three HTML templates in `supabase/templates` for registration, recovery and secure email change. The site links in those emails carry no token. The user enters the code so a mail link scanner cannot consume it. Try the old and new inboxes for a secure address change and verify that a fresh login uses the same member UUID. Test security notifications and failed delivery separately. Supabase Auth's SMTP settings and template configuration are separate from its SQL migrations.

## Acceptance

Run the EN and IT account flows with real staging Auth and test delivery before asking for owner acceptance. Exercise an expired code, duplicate signup, resend limit, a fresh browser, sign-out-all, a password manager, wrong current password, and both secure email-change confirmations. Check that the original venue link survives same-browser signup and login. Confirm authorization against the current database session after sign-out. Check that a queued closure immediately removes contributions, then verify the account processing and export flows once the job runner and Studio support functions are in place. The account APIs must stay separate from billing.

[Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Supabase sign-out](https://supabase.com/docs/guides/auth/signout)

## Reviews and Studio

Enable `LA_WORLD_REVIEWS_ENABLED` only on the staging Worker after the account and review journeys are ready. Public reports need a separate configured Turnstile site key and secret (`LA_WORLD_REPORT_TURNSTILE_SITE_KEY` and `LA_WORLD_REPORT_TURNSTILE_SECRET`) and a separate 32-byte base64url secret (`LA_WORLD_REPORT_FINGERPRINT_KEY`). The database limits report intake using a daily keyed fingerprint from the trusted Cloudflare address. It stores no raw network address in report records.

Protect both `/studio/world-cuisines/*` and `/api/studio/world-cuisines/*` with the same Cloudflare Access application and an allow rule for Paolo. Record the application audience in `LA_WORLD_STUDIO_AUDIENCE`, the verified lowercase login email in `LA_WORLD_STUDIO_OWNER` and the same value in the staging database's `owner_subject`. Set `LA_WORLD_STUDIO_ENABLED` only for the configured site. The Worker checks the verified audience and identity and the database checks the bound owner again. Stage with synthetic data before inviting real reviewers. [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
