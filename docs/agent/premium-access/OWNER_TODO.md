# Stripe Sandbox owner review

Connect the restricted test key from the London Advanced Sandbox on the private Membership Sandbox page. The setup form verifies the configured prices and stores the key encrypted for the signed-in membership. A managed runtime secret named `STRIPE_SANDBOX_KEY` takes precedence if present. The integration needs Checkout Sessions write, Prices read, PaymentIntents and Charges read, Subscriptions and Invoices read, for historical Annual records. Keep Stripe Tax off for this test.

Run a successful test Pass and Annual checkout from the Membership Sandbox, then confirm access across the tools. Verify that both new purchases appear under Payments, show an access end date, and create no subscription. The original recurring test subscription is scheduled to end at the end of its paid period. Expiry reminder scheduling and delivery are pending.

For independent sign-in, use a dedicated Supabase test project with email/password and Confirm email enabled. Under Authentication → URL Configuration, set the Site URL to the private preview's `/account/` URL. The standard signup and password-reset emails support the preview. Keep the email link in the same browser as the originating account request. Use a permitted project-team inbox with built-in mail. The private preview uses `AUTH_SANDBOX_URL` and `AUTH_SANDBOX_PUBLISHABLE_KEY` from this project.

### Before opening the invitation pilot

- Share the private sandbox with named external viewers. Verify that confirmation and recovery reach one invited test inbox; Mailtrap Email Testing captures email and its inbox is not an external sending service.
- Use the owner support handbook and replay both plans, decline and switch, skip the return page, refund, expiry, second account and group status. Use Stripe test cards only.

### Before any approved live launch

- Build the production auth and billing adapter with independent DB, keys and webhook configuration. Leave sandbox records and their Stripe object IDs in the sandbox. Establish server-side activation and checkout pause flags, reconcile Stripe events idempotently, and keep Journal, Itineraries and the four standalone tools openly accessible.
- Revalidate public English and Italian landing pages, canonical and alternate tags, indexable demos, consent and support copy. Arrange transactional email delivery, Facebook moderation and the handling of partial refunds and disputes, then set the approved date in Europe/London.
