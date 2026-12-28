import assert from "node:assert/strict";
import test from "node:test";
import { runOwnerReviewNotifications } from "../worker/members/owner-review-alerts.mjs";

const revision = "00000000-0000-4000-8000-000000000001";
const lease = "00000000-0000-4000-8000-000000000002";
const env = {
  LA_MEMBER_ORIGIN: "https://www.londonadvanced.com", LA_WORLD_REVIEWS_ENABLED: "true",
  LA_SUPABASE_URL: "https://testproject.supabase.co", LA_SUPABASE_SECRET_KEY: "fixture-service-secret",
};
function fixture() {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ endpoint: url.split("/").at(-1), body: JSON.parse(options.body) });
    assert.equal(options.headers.apikey, env.LA_SUPABASE_SECRET_KEY);
    if (url.endsWith("la_claim_owner_review_alerts")) return Response.json([{ revision_id: revision, lease_id: lease, venue_id: "example-restaurant" }]);
    if (url.endsWith("la_finish_owner_review_alert")) return Response.json(true);
    assert.fail("Unexpected upstream");
  };
  return { calls, fetchImpl };
}
test("owner alerts are production-only and require the email binding", async () => {
  const closed = () => assert.fail("Disabled alert job contacted a service");
  await runOwnerReviewNotifications(env, closed);
  await runOwnerReviewNotifications({ ...env, LA_MEMBER_ORIGIN: "https://staging.example.test", CONTACT_EMAIL: { send: closed } }, closed);
  await runOwnerReviewNotifications({ ...env, LA_WORLD_REVIEWS_ENABLED: "false", CONTACT_EMAIL: { send: closed } }, closed);
});
test("owner alert uses fixed destination and protected moderation link", async () => {
  const { calls, fetchImpl } = fixture();
  const messages = [];
  await runOwnerReviewNotifications({ ...env, CONTACT_EMAIL: { async send(msg) { messages.push(msg); return { messageId: "test-id" }; } } }, fetchImpl);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, "info@londonadvanced.com");
  assert.equal(messages[0].from.email, "notifications@alerts.londonadvanced.com");
  assert.match(messages[0].text, /example-restaurant/);
  assert.match(messages[0].text, /https:\/\/www\.londonadvanced\.com\/studio\/world-cuisines\//);
  assert.deepEqual(calls, [
    { endpoint: "la_claim_owner_review_alerts", body: { max_items: 5 } },
    { endpoint: "la_finish_owner_review_alert", body: { operation: revision, lease, outcome: "sent" } },
  ]);
});
test("a failed delivery is queued for retry instead of being marked sent", async () => {
  const { calls, fetchImpl } = fixture();
  await runOwnerReviewNotifications({ ...env, CONTACT_EMAIL: { async send() { throw new Error("fixture delivery failure"); } } }, fetchImpl);
  assert.deepEqual(calls.at(-1).body, { operation: revision, lease, outcome: "delivery_retry" });
});
