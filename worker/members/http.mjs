import { Buffer } from "node:buffer";

export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const branchId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const knownFailures = new Map(Object.entries({
  terms_required: 409, verification_required: 401, invalid_profile: 400, account_closing: 403,
  account_unavailable: 403, profile_required: 409, invalid_account_request: 400,
  contribution_unavailable: 403, intake_paused: 403, review_unavailable: 404, venue_unavailable: 404,
  review_changed: 409, report_changed: 409, appeal_changed: 409, account_changed: 409, intake_changed: 409,
  review_rate_limit: 429, report_rate_limit: 429, owner_required: 403, operation_conflict: 409,
  invalid_report: 400, invalid_appeal: 400, appeal_exists: 409,
  invalid_queue: 400, invalid_review: 400, invalid_decision: 400, invalid_withdrawal: 400,
}));

function json(status, body, cookie) {
  const headers = new Headers(noStore);
  if (cookie) headers.set("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
}
export const failure = (code, status = 400, cookie) => json(status, { error: code }, cookie);
export const success = (body = {}, cookie) => json(200, { ok: true, ...body }, cookie);

export async function readData(request) {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") ?? "")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const decoder = new TextDecoder();
  let body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const fields = JSON.parse(body + decoder.decode());
    return fields && typeof fields === "object" && !Array.isArray(fields) ? fields : null;
  } catch {
    return null;
  }
}

export function supabaseRpc(env, fetchImpl) {
  return async (operation, parameters, { bearer, admin = false } = {}) => {
    const apiKey = admin ? env.LA_SUPABASE_SECRET_KEY : env.LA_SUPABASE_PUBLISHABLE_KEY;
    if (!apiKey || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.LA_SUPABASE_URL ?? "")) {
      return { error: failure("account_service_unavailable", 503) };
    }
    const headers = { apikey: apiKey, "Content-Type": "application/json" };
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    try {
      const response = await fetchImpl(`${env.LA_SUPABASE_URL}/rest/v1/rpc/${operation}`, {
        method: "POST", headers, body: JSON.stringify(parameters),
      });
      const data = await response.json();
      if (response.ok) return { data };
      const code = data?.message;
      const status = knownFailures.get(code);
      if (status) return { error: failure(code, status) };
    } catch {
      // Preserve a generic public error if the database or transport is unavailable.
    }
    return { error: failure("account_service_unavailable", 503) };
  };
}

export const boundedOffset = value => /^\d{1,5}$/.test(value ?? "") ? Math.min(10000, Number(value)) : 0;

export async function checkTurnstile(token, ip, secret, hostname, fetchImpl) {
  if (typeof token !== "string" || !token.trim() || token.length > 2048 || !secret) return false;
  const response = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ response: token, remoteip: ip, secret }),
  });
  const result = await response.json();
  return response.ok && result.success === true && result.hostname === hostname && result.action === "review_report";
}

export async function networkFingerprint(value, secret) {
  if (!value || !/^[\w-]{43}$/.test(secret ?? "")) return null;
  const key = await crypto.subtle.importKey("raw", Buffer.from(secret, "base64url"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const day = new Date().toISOString().slice(0, 10);
  const data = new TextEncoder().encode(`report:${day}:${value}`);
  return Buffer.from(await crypto.subtle.sign("HMAC", key, data)).toString("hex");
}
