import assert from "node:assert/strict";
import test from "node:test";
import { runWorldAccountJobs } from "../worker/members/account-jobs.mjs";

const origin = "https://staging.example.test";
const id = "00000000-0000-4000-8000-000000000001";
const operation = "00000000-0000-4000-8000-000000000002";
const lease = "00000000-0000-4000-8000-000000000003";
const env = { LA_MEMBER_ORIGIN: origin, LA_SUPABASE_URL: "https://testproject.supabase.co", LA_SUPABASE_SECRET_KEY: "fixture-key" };

test("account jobs are closed by default and an enabled closure uses its guarded lease", async () => {
  await runWorldAccountJobs(env, () => assert.fail("Closed jobs contacted an upstream"));
  const calls = [];
  await runWorldAccountJobs({ ...env, LA_ACCOUNT_CLOSURE_JOBS: "true" }, async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("la_claim_closure_jobs")) return Response.json([{ id: operation, member_id: id, lease_id: lease }]);
    if (url.endsWith(`/auth/v1/admin/users/${id}`)) return Response.json({});
    if (url.endsWith("la_finish_closure_job")) return Response.json(true);
    throw new Error("Unexpected fixture URL");
  });
  const auth = calls.find(call => call.init.method === "DELETE");
  assert.equal(auth.init.method, "DELETE");
  assert.equal(new Headers(auth.init.headers).get("apikey"), env.LA_SUPABASE_SECRET_KEY);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { operation, lease, outcome: "completed" });
});

test("staging notifications go only to the configured email testing inbox", async () => {
  const cfg = { ...env, LA_ACCOUNT_NOTIFICATION_JOBS: "true", LA_MAILTRAP_API_TOKEN: "fake-token", LA_ACCOUNT_MAIL_FROM: "accounts@example.test" };
  await runWorldAccountJobs(cfg, () => assert.fail("An unconfigured staging email job attempted delivery"));
  const calls = [];
  await runWorldAccountJobs({ ...cfg, LA_MAILTRAP_INBOX_ID: "123456" }, async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("la_claim_review_notifications")) return Response.json([{ id: operation, lease_id: lease, locale: "it", email: "reader@example.test", kind: "review_decision", venue_id: "test-venue" }]);
    if (url.startsWith("https://sandbox.api.mailtrap.io/")) return Response.json({ success: true });
    if (url.endsWith("la_finish_review_notification")) return Response.json(true);
    throw new Error("Unexpected fixture URL");
  });
  assert.equal(calls[1].url, "https://sandbox.api.mailtrap.io/api/send/123456");
  const mail = JSON.parse(calls[1].init.body);
  assert.match(mail.subject, /aggiornamento/);
  assert.equal(mail.reply_to.email, "info@londonadvanced.com");
  assert.match(mail.text, /it\/account\/\?venue=test-venue/);
  assert.deepEqual(JSON.parse(calls[2].init.body), { operation, lease, outcome: "sent" });
});
