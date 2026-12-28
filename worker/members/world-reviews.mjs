import { boundedOffset, branchId, checkTurnstile, failure, networkFingerprint, readData, success, supabaseRpc, uuid } from "./http.mjs";

const scoreKeys = ["overall", "location", "variety", "quality", "value"];
const reportCategories = new Set(["fake_or_incentivised", "conflict", "personal_information", "harassment", "dispute", "other"]);
const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleMemberReviews(action, url, body, rpc, bearer, cookie, enabled) {
  if (!enabled) return failure("not_found", 404);
  if (action === "reviews") {
    const branch = url.searchParams.get("venue");
    if (branch && !branchId.test(branch)) return failure("venue_unavailable", 404);
    const result = await rpc("la_my_world_reviews", { branch }, { bearer });
    return result.error ?? success({ reviews: result.data }, cookie);
  }
  const branch = body.venue;
  if (typeof branch !== "string" || !branchId.test(branch)) return failure("venue_unavailable", 404);
  if (action === "appeal-review") {
    if (!uuid.test(body.revision ?? "") || typeof body.text !== "string" || body.text.trim().length < 20 || body.text.length > 1500) {
      return failure("invalid_appeal");
    }
    const result = await rpc("la_appeal_world_review", { branch, expected_revision: body.revision, appeal_text: body.text }, { bearer });
    return result.error ?? success({ receipt: result.data }, cookie);
  }
  if (action === "withdraw-review") {
    if (!uuid.test(body.revision ?? "") || !["draft", "all"].includes(body.part)) return failure("invalid_withdrawal");
    const result = await rpc("la_withdraw_world_review", { branch, expected_revision: body.revision, part: body.part }, { bearer });
    return result.error ?? success({ review: result.data }, cookie);
  }
  const { text, visitMonth, operation, previousRevision, firsthand, conflictFree } = body;
  if (!uuid.test(operation ?? "") || (previousRevision != null && !uuid.test(previousRevision)) ||
    typeof text !== "string" || text.trim().length < 20 || text.length > 1500 ||
    !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(visitMonth ?? "") || firsthand !== true || conflictFree !== true ||
    !scoreKeys.every(key => Number.isInteger(body[key]) && body[key] >= 1 && body[key] <= 5)) return failure("invalid_review");
  const scores = Object.fromEntries(scoreKeys.map(key => [`${key}_score`, body[key]]));
  const result = await rpc("la_submit_world_review", {
    branch, operation, previous_revision: previousRevision ?? null, review_text: text, visit_date: `${visitMonth}-01`,
    first_hand: firsthand, conflict_free: conflictFree, ...scores,
  }, { bearer });
  return result.error ?? success({ review: result.data }, cookie);
}

export async function handlePublicReviews(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (env.LA_WORLD_REVIEWS_ENABLED !== "true" || url.origin !== env.LA_MEMBER_ORIGIN) return failure("not_found", 404);
  const rpc = supabaseRpc(env, fetchImpl);
  if (request.method === "GET" && url.pathname === "/api/world-cuisines/review-summaries") {
    const result = await rpc("la_public_world_review_summaries", {});
    return result.error ?? success({ summaries: result.data });
  }
  const match = /^\/api\/world-cuisines\/venues\/([^/]+)\/reviews$/.exec(url.pathname);
  if (request.method === "GET" && match && branchId.test(match[1])) {
    const result = await rpc("la_public_venue_reviews", { branch: match[1], page_size: 20, page_start: boundedOffset(url.searchParams.get("offset")) });
    return result.error ?? success({ ...result.data, reportSiteKey: env.LA_WORLD_REPORT_TURNSTILE_SITE_KEY || null });
  }
  if (request.method !== "POST" || url.pathname !== "/api/world-cuisines/reports") return failure("not_found", 404);
  if (request.headers.get("Origin") !== url.origin) return failure("origin_required", 403);
  const body = await readData(request);
  if (!body || !uuid.test(body.operation ?? "") || !uuid.test(body.reviewId ?? "") || !uuid.test(body.revision ?? "") ||
    !reportCategories.has(body.category) || typeof body.details !== "string" || body.details.trim().length < 10 || body.details.length > 1500) {
    return failure("invalid_report");
  }
  const reply = typeof body.replyEmail === "string" ? body.replyEmail.trim() : "";
  if (reply && (reply.length > 254 || !mail.test(reply))) return failure("invalid_report");
  try {
    const ip = request.headers.get("CF-Connecting-IP");
    const fingerprint = await networkFingerprint(ip, env.LA_WORLD_REPORT_FINGERPRINT_KEY);
    if (!fingerprint || !env.LA_WORLD_REPORT_TURNSTILE_SECRET) return failure("account_service_unavailable", 503);
    if (!await checkTurnstile(body.captchaToken, ip, env.LA_WORLD_REPORT_TURNSTILE_SECRET, url.hostname, fetchImpl)) {
      return failure("captcha_required");
    }
    const result = await rpc("la_report_world_review", {
      operation: body.operation, target: body.reviewId, revision: body.revision, reason_category: body.category,
      description: body.details, contact_email: reply || null, network_key: fingerprint,
    }, { admin: true });
    return result.error ?? success({ receipt: result.data });
  } catch {
    return failure("account_service_unavailable", 503);
  }
}
