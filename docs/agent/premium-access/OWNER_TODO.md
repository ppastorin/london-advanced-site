# Stripe Sandbox owner review

Connect the restricted test key from the London Advanced Sandbox on the private Membership Sandbox page. The setup form verifies the configured prices and stores the key encrypted for the signed-in membership. A managed runtime secret named `STRIPE_SANDBOX_KEY` takes precedence if present. The integration needs Checkout Sessions write, Prices read, PaymentIntents and Charges read, Subscriptions and Invoices read, and Customer Portal write. Keep Stripe Tax off for this test.

Run a successful test Pass and Annual checkout from the Membership Sandbox, then confirm access across the tools. Use the test portal for cancellation. Test Clock scenarios and signed Stripe events belong to the lifecycle stage.

For independent sign-in, use a dedicated Supabase test project. Enable email/password and Confirm email, and include `{{ .Token }}` in both Confirm signup and Reset password templates. Set the private preview's `AUTH_SANDBOX_URL` and `AUTH_SANDBOX_PUBLISHABLE_KEY` from that project. For the built-in mail service, test with a permitted project-team inbox, or configure SMTP in the test project. Use a password unique to the sandbox.
