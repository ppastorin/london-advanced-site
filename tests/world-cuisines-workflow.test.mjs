import assert from "node:assert/strict";
import test from "node:test";
import { Buffer } from "node:buffer";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { handlePublicReviews, handleMemberReviews } from "../worker/members/world-reviews.mjs";
import { handleWorldStudio } from "../worker/members/world-studio.mjs";

const origin = "https://preview.example.test";
const owner = "owner@example.test";
const reviewId = "00000000-0000-4000-8000-000000000001";
const revision = "00000000-0000-4000-8000-000000000002";
const operation = "00000000-0000-4000-8000-000000000003";
const env = {
  LA_MEMBER_ORIGIN: origin, LA_WORLD_REVIEWS_ENABLED: "true",
  LA_WORLD_REPORT_TURNSTILE_SITE_KEY: "test-site-key", LA_WORLD_REPORT_TURNSTILE_SECRET: "test-verification-secret",
  LA_WORLD_REPORT_FINGERPRINT_KEY: Buffer.alloc(32, 11).toString("base64url"),
  LA_SUPABASE_URL: "https://testproject.supabase.co", LA_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key", LA_SUPABASE_SECRET_KEY: "test-server-key",
  LA_WORLD_STUDIO_ENABLED: "true", LA_WORLD_STUDIO_OWNER: owner, LA_WORLD_STUDIO_AUDIENCE: "test-audience",
  LA_WORLD_STUDIO_ISSUER: "https://test-team.cloudflareaccess.com",
};
const form = (suffix, fields, requestOrigin = origin) => new Request(origin + suffix, {
  method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.1" }, body: JSON.stringify(fields),
});

test("public approved reviews use the anonymous projection and report intake verifies the challenge", async () => {
  const calls = [];
  const fetchImpl = async (input, init) => {
    calls.push({ input, init });
    if (input.endsWith("siteverify")) return Response.json({ success: true, hostname: "preview.example.test", action: "review_report" });
    if (input.endsWith("la_public_venue_reviews")) return Response.json({ count: 0, reviews: [], average: null });
    if (input.endsWith("la_report_world_review")) return Response.json(operation);
    throw new Error("Unexpected provider call");
  };
  const endpoint = origin + "/api/world-cuisines/venues/example-venue/reviews";
  const closed = await handlePublicReviews(new Request(endpoint), { ...env, LA_WORLD_REVIEWS_ENABLED: "false" }, fetchImpl);
  assert.equal(closed.status, 404);
  const publicResults = await handlePublicReviews(new Request(endpoint), env, fetchImpl);
  assert.equal(publicResults.status, 200);
  assert.equal(calls[0].init.headers.apikey, env.LA_SUPABASE_PUBLISHABLE_KEY);
  const report = await handlePublicReviews(form("/api/world-cuisines/reports", {
    operation, reviewId, revision, category: "other", details: "Review concern from a reader.", captchaToken: "fixture-token",
  }), env, fetchImpl);
  assert.equal(report.status, 200);
  assert.equal((await report.json()).receipt, operation);
  const reportCall = calls.find(item => item.input.endsWith("la_report_world_review"));
  const { network_key: networkKey } = JSON.parse(reportCall.init.body);
  assert.match(networkKey, /^[a-f0-9]{64}$/);
  assert.ok(!reportCall.init.body.includes("192.0.2.1"));
});

test("members must submit five independent scores and both attestations", async () => {
  const body = {
    venue: "example-venue", previousRevision: null, text: "Visited the venue and sampled two dishes.", visitMonth: "2026-10", operation,
    firsthand: true, conflictFree: true, overall: 5, location: 3, variety: 4, quality: 5, value: 4,
  };
  const url = new URL(origin + "/api/account/submit-review");
  const stub = async (func, fields, credentials) => {
    assert.equal(func, "la_submit_world_review");
    assert.equal(credentials.bearer, "fixture-jwt");
    assert.equal(fields.location_score, 3);
    assert.equal(fields.value_score, 4);
    assert.equal(fields.visit_date, "2026-10-01");
    return { data: { state: "pending" } };
  };
  assert.equal((await handleMemberReviews("submit-review", url, body, stub, "fixture-jwt", null, true)).status, 200);
  for (const invalid of [{ firsthand: false }, { conflictFree: false }, { quality: 6 }, { value: "4" }]) {
    const response = await handleMemberReviews("submit-review", url, { ...body, ...invalid }, () => assert.fail("Invalid write reached the database"), "fixture-jwt", null, true);
    assert.equal(response.status, 400);
  }
});

test("the Studio requires the owner's signed Access JWT for queues, decisions and static assets", async () => {
  const suffix = "/studio/world-cuisines/api/queue?category=reports";
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const key = { ...await exportJWK(publicKey), kid: "test-signing-key", alg: "RS256" };
  const certs = env.LA_WORLD_STUDIO_ISSUER + "/cdn-cgi/access/certs";
  const assertion = ({ email = owner, issuer = env.LA_WORLD_STUDIO_ISSUER,
    audience = env.LA_WORLD_STUDIO_AUDIENCE, expires = "5m", signer = privateKey } = {}) =>
    new SignJWT({ email }).setProtectedHeader({ alg: "RS256", kid: key.kid })
      .setIssuer(issuer).setAudience(audience).setSubject("account-owner").setIssuedAt()
      .setExpirationTime(expires).sign(signer);
  const request = (pathname, token) => new Request(origin + pathname, {
    headers: token ? { "Cf-Access-Jwt-Assertion": token } : {},
  });
  const denyProvider = async input => {
    if (String(input) === certs) return Response.json({ keys: [key] });
    assert.fail("Database queried before owner verification");
  };
  const { privateKey: untrustedKey } = await generateKeyPair("RS256");
  for (const token of [undefined, await assertion({ email: "member@example.test" }),
    await assertion({ issuer: "https://wrong-team.cloudflareaccess.com" }),
    await assertion({ audience: "another-app" }), await assertion({ expires: 1000 }),
    await assertion({ signer: untrustedKey })]) {
    assert.equal((await handleWorldStudio(request(suffix, token), env, denyProvider)).status, 403);
  }

  const fixture = async (input, options) => {
    if (String(input) === certs) return Response.json({ keys: [key] });
    assert.equal(options.headers.apikey, env.LA_SUPABASE_SECRET_KEY);
    assert.equal(JSON.parse(options.body).studio_subject, owner);
    return Response.json(input.endsWith("la_world_studio_queue") ? { intakeOpen: false, items: [] } : { decisionId: operation });
  };
  const token = await assertion();
  const visible = await handleWorldStudio(request(suffix, token), env, fixture);
  assert.equal(visible.status, 200);
  assert.match(visible.headers.get("Cache-Control"), /no-store/);
  const signedForm = (requestOrigin = origin) => {
    const fields = { target: reviewId, operation, reason: "Review meets the guidelines.", revision, change: "approve" };
    const request = form("/studio/world-cuisines/api/decision", fields, requestOrigin);
    request.headers.set("Cf-Access-Jwt-Assertion", token);
    return request;
  };
  assert.equal((await handleWorldStudio(signedForm("https://other.example.test"), env, denyProvider)).status, 403);
  const approved = await handleWorldStudio(signedForm(), env, fixture);
  assert.equal((await approved.json()).decisionId, operation);
  const assets = { ...env, ASSETS: { fetch: async () => new Response("Studio") } };
  const assetURL = "/studio/world-cuisines/";
  assert.equal((await handleWorldStudio(request(assetURL, await assertion({ email: "member@example.test" })), assets, denyProvider)).status, 403);
  assert.equal(await (await handleWorldStudio(request(assetURL, token), assets, denyProvider)).text(), "Studio");
});
