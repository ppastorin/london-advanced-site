import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { boundedOffset, failure, readData, success, supabaseRpc, uuid } from "./http.mjs";

const root = "/studio/world-cuisines/api/";
const queues = new Set(["reviews", "published", "reports", "appeals", "accounts", "requests", "history"]);

const accessKeySets = new Map();

function keysFor(issuer, fetchImpl) {
  const endpoint = new URL("/cdn-cgi/access/certs", issuer);
  if (fetchImpl !== fetch) {
    return createRemoteJWKSet(endpoint, { [customFetch]: fetchImpl });
  }
  if (!accessKeySets.has(issuer)) accessKeySets.set(issuer, createRemoteJWKSet(endpoint));
  return accessKeySets.get(issuer);
}

async function ownerIdentity(request, env, fetchImpl) {
  const issuer = env.LA_WORLD_STUDIO_ISSUER;
  if (env.LA_WORLD_STUDIO_ENABLED !== "true" || new URL(request.url).origin !== env.LA_MEMBER_ORIGIN ||
    !env.LA_WORLD_STUDIO_OWNER || !env.LA_WORLD_STUDIO_AUDIENCE ||
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer ?? "")) return null;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || token.length > 8192) return null;
  try {
    const { payload } = await jwtVerify(token, keysFor(issuer, fetchImpl), {
      issuer, audience: env.LA_WORLD_STUDIO_AUDIENCE, algorithms: ["RS256"],
      requiredClaims: ["exp", "sub", "email"],
    });
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    return email && email === env.LA_WORLD_STUDIO_OWNER.trim().toLowerCase() ? email : null;
  } catch {
    return null;
  }
}

export async function handleWorldStudio(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const studio_subject = await ownerIdentity(request, env, fetchImpl);
  if (!studio_subject) return failure("owner_required", 403);
  if (!url.pathname.startsWith(root)) {
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  const action = url.pathname.slice(root.length);
  const rpc = supabaseRpc(env, fetchImpl);
  if (action === "queue" && request.method === "GET") {
    const category = url.searchParams.get("category") ?? "reviews";
    if (!queues.has(category)) return failure("invalid_queue");
    const result = await rpc("la_world_studio_queue", { studio_subject, category, page_start: boundedOffset(url.searchParams.get("offset")) }, { admin: true });
    return result.error ?? success(result.data);
  }
  if (request.method !== "POST" || !["decision", "action", "account-export", "account-request"].includes(action)) return failure("not_found", 404);
  if (request.headers.get("Origin") !== url.origin) return failure("origin_required", 403);
  const input = await readData(request);
  if (action === "account-export") {
    if (!input || !uuid.test(input.target ?? "")) return failure("invalid_account_request");
    const result = await rpc("la_open_account_export", { studio_subject, request_ref: input.target }, { admin: true });
    if (result.error) return result.error;
    const response = success({ export: result.data });
    response.headers.set("Content-Disposition", `attachment; filename="london-advanced-export-${input.target}.json"`);
    return response;
  }
  if (action === "account-request") {
    if (!input || !uuid.test(input.target ?? "") || typeof input.reason !== "string" || !input.reason.trim() ||
        input.reason.length > 1000 || !["complete_export", "retry_closure"].includes(input.change)) return failure("invalid_decision");
    const result = await rpc("la_resolve_account_request", {
      studio_subject, request_ref: input.target, new_action: input.change, explanation: input.reason,
    }, { admin: true });
    return result.error ?? success({ updated: result.data });
  }
  if (!input || !uuid.test(input.operation ?? "") || typeof input.reason !== "string" ||
    input.reason.trim().length < 1 || input.reason.length > 1000 || (input.target != null && !uuid.test(input.target))) {
    return failure("invalid_decision");
  }
  const base = { studio_subject, operation: input.operation, target: input.target ?? null, explanation: input.reason };
  if (action === "decision") {
    if (!input.target || !uuid.test(input.revision ?? "") || !["approve", "return", "reject", "remove"].includes(input.change)) {
      return failure("invalid_decision");
    }
    const result = await rpc("la_decide_world_review", { ...base, expected_revision: input.revision, decision: input.change }, { admin: true });
    return result.error ?? success(result.data);
  }
  if (!["account_reactivate", "account_suspend", "intake_open", "intake_pause", "appeal_resolve", "appeal_restore", "report_resolve"].includes(input.change) ||
      typeof input.expected !== "string") return failure("invalid_decision");
  const result = await rpc("la_world_studio_action", { ...base, expected: input.expected, action_kind: input.change }, { admin: true });
  return result.error ?? success(result.data);
}
