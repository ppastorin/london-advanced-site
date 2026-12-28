import { branchId, supabaseRpc, uuid } from "./http.mjs";

const origin = "https://www.londonadvanced.com";
const studio = origin + "/studio/world-cuisines/";

// Only process the production queue. The recipient and sender are fixed server-side.
export async function runOwnerReviewNotifications(env, fetchImpl = fetch) {
  if (env.LA_MEMBER_ORIGIN !== origin || env.LA_WORLD_REVIEWS_ENABLED !== "true" ||
      !env.LA_SUPABASE_SECRET_KEY || typeof env.CONTACT_EMAIL?.send !== "function") return;
  const rpc = supabaseRpc(env, fetchImpl);
  const claimed = await rpc("la_claim_owner_review_alerts", { max_items: 5 }, { admin: true });
  if (!Array.isArray(claimed.data)) {
    console.error(JSON.stringify({ event: "world_owner_review_alert_claim_failed" }));
    return;
  }
  for (const job of claimed.data) {
    if (!uuid.test(job.revision_id ?? "") || !uuid.test(job.lease_id ?? "") || !branchId.test(job.venue_id ?? "")) continue;
    let outcome = "delivery_retry";
    try {
      await env.CONTACT_EMAIL.send({
        from: { email: "notifications@alerts.londonadvanced.com", name: "London Advanced" },
        to: "info@londonadvanced.com",
        subject: "London Advanced: restaurant review awaiting approval",
        text: "A new or revised World Cuisines restaurant review is awaiting your approval.\n\n" +
          "Restaurant reference: " + job.venue_id + "\n\n" +
          "Open the secure moderation queue to read the review and approve, return or reject it:\n" + studio,
      });
      outcome = "sent";
    } catch {
      console.error(JSON.stringify({ event: "world_owner_review_alert_delivery_failed" }));
    }
    const finished = await rpc("la_finish_owner_review_alert", {
      operation: job.revision_id, lease: job.lease_id, outcome,
    }, { admin: true });
    if (finished.data !== true) console.error(JSON.stringify({ event: "world_owner_review_alert_finish_failed" }));
  }
}
