import assert from "node:assert/strict";
import test from "node:test";
import { Buffer } from "node:buffer";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { handleMemberAccount } from "../worker/members/account.mjs";
import { sessionCodec } from "../worker/members/session.mjs";
import { buildMemberAccounts } from "../scripts/build-member-accounts.mjs";

const origin = "https://preview.example.test";
const memberId = "00000000-0000-4000-8000-000000000001";
const terms = "test-version";
const email = "reader@example.test";
const currentPassword = "A long current password";
const env = {
  LA_MEMBER_ENABLED: "true", LA_MEMBER_REGISTRATION: "true", LA_MEMBER_ORIGIN: origin,
  LA_SUPABASE_URL: "https://testproject.supabase.co", LA_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
  LA_MEMBER_SESSION_KEY: Buffer.alloc(32, 42).toString("base64url"), LA_MEMBER_TERMS_VERSION: terms,
  LA_SUPABASE_SECRET_KEY: "test-server-key",
};
const emptyProfile = { state: null, acceptedTerms: null, requiredTerms: terms };
const completeProfile = { state: "active", firstName: "Reader", lastName: "Test", locale: "en", acceptedTerms: terms, requiredTerms: terms };
const claim = document => Buffer.from(JSON.stringify(document)).toString("base64url");
const accessToken = `${claim({ alg: "HS256", typ: "JWT" })}.${claim({ exp: Math.ceil(Date.now() / 1e3 + 1200), sub: memberId })}.c2ln`;
const refreshToken = "test-provider-refresh-token";
const user = { id: memberId, email, aud: "authenticated", email_confirmed_at: "2026-01-01T00:00:00Z", user_metadata: {} };
const providerSession = { access_token: accessToken, refresh_token: refreshToken, expires_in: 1200, token_type: "bearer", user };

function send(endpoint, fields, stubFetch, configuration = env, extraHeaders = {}) {
  return handleMemberAccount(new Request(origin + `/api/account/${endpoint}`, {
    method: fields ? "POST" : "GET",
    headers: { ...(fields ? { "Content-Type": "application/json", Origin: origin } : {}), ...extraHeaders },
    body: fields ? JSON.stringify(fields) : undefined,
  }), configuration, stubFetch);
}

function fixture(overrides = {}) {
  const calls = [];
  let liveProfile = completeProfile;
  const provider = async (input, init = {}) => {
    const url = new URL(input);
    const body = init.body ? JSON.parse(init.body) : null;
    const headers = new Headers(init.headers);
    const endpoint = url.pathname + url.search;
    calls.push({ endpoint, body, headers, method: init.method });
    if (Object.hasOwn(overrides, endpoint)) return overrides[endpoint]({ body, headers, url });
    if (url.pathname === "/auth/v1/token") return Response.json(providerSession);
    if (url.pathname === "/auth/v1/logout") return new Response(null, { status: 204 });
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    if (url.pathname.endsWith("/la_member_profile")) return Response.json(liveProfile);
    if (url.pathname.endsWith("/la_save_member_profile")) {
      liveProfile = { ...completeProfile, firstName: body.given_name, lastName: body.family_name };
      return Response.json(liveProfile);
    }
    if (url.pathname.endsWith("/la_request_member_data")) return Response.json(body.operation);
    throw new Error("Unexpected test endpoint");
  };
  return { calls, provider };
}

function cookieFrom(response) {
  return response.headers.get("Set-Cookie")?.split(";")[0];
}

test("account routes default closed and require exact same-origin JSON writes", async () => {
  const unreachable = () => assert.fail("Provider must not be called for closed or invalid requests");
  assert.equal((await send("options", null, unreachable, { ...env, LA_MEMBER_ENABLED: "false" })).status, 404);
  assert.equal((await send("login", { email }, unreachable, env, { Origin: "https://other.example.test" })).status, 403);
  assert.equal((await send("login", { email }, unreachable, env, { "Content-Type": "text/plain" })).status, 400);
  assert.equal((await send("signup", { email }, unreachable, { ...env, LA_MEMBER_REGISTRATION: "false" })).status, 403);
  assert.equal((await send("login", { email, password: "x".repeat(10000) }, unreachable)).status, 400);
});

test("login seals provider tokens and settings require a verified, live member", async () => {
  const { calls, provider } = fixture();
  const login = await send("login", { email, password: currentPassword }, provider);
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { ok: true, profile: completeProfile });
  assert.match(login.headers.get("Cache-Control"), /no-store/);
  assert.match(login.headers.get("Set-Cookie"), /^__Host-la_member=.*; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800$/);
  const Cookie = cookieFrom(login);
  assert.ok(!Cookie.includes(accessToken) && !Cookie.includes(refreshToken));
  const session = await send("session", null, provider, env, { Cookie });
  assert.deepEqual(await session.json(), { ok: true, member: { email, profile: completeProfile } });
  const save = await send("profile", { firstName: "New", lastName: "Name", locale: "it" }, provider, env, { Cookie });
  assert.equal((await save.json()).profile.firstName, "New");
  const reauth = await send("password", { currentPassword, password: "A much longer new password" }, provider, env, { Cookie });
  assert.equal(reauth.status, 200);
  assert.match(reauth.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.ok(calls.some(call => call.endpoint === "/auth/v1/logout?scope=global"));
});

test("registration and email codes produce a profile after verification without leaking Auth tokens", async () => {
  const metadata = { registration_profile: { given_name: "Reader", family_name: "Test", preferred_locale: "en", accepted_version: terms } };
  const { calls, provider } = fixture({
    "/auth/v1/signup": ({ body }) => {
      assert.deepEqual(body.data, metadata);
      return Response.json({ user: { ...user, email_confirmed_at: null } });
    },
    "/auth/v1/verify": ({ body }) => {
      assert.equal(body.type, "email");
      return Response.json({ ...providerSession, user: { ...user, user_metadata: metadata } });
    },
    "/rest/v1/rpc/la_member_profile": () => Response.json(emptyProfile),
  });
  const result = await send("signup", { firstName: "Reader", lastName: "Test", locale: "en", email, password: currentPassword, acceptedTerms: terms }, provider);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Set-Cookie"), null);
  const confirmation = await send("verify", { email, code: "123456" }, provider);
  assert.equal(confirmation.status, 200);
  assert.equal((await confirmation.json()).profile.firstName, "Reader");
  assert.ok(calls.some(call => call.endpoint === "/rest/v1/rpc/la_save_member_profile"));
});

test("recovery stays generic and resetting the password revokes sessions without signing the visitor in", async () => {
  const { calls, provider } = fixture({
    "/auth/v1/recover": () => Response.json({ code: "user_not_found", msg: "Fixture for an unknown account" }, { status: 404 }),
    "/auth/v1/verify": ({ body }) => {
      assert.equal(body.type, "recovery");
      return Response.json(providerSession);
    },
  });
  assert.deepEqual(await (await send("recover", { email }, provider)).json(), { ok: true });
  const response = await send("reset", { email, code: "123456", password: "A different long password" }, provider);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.ok(calls.some(call => call.endpoint === "/auth/v1/logout?scope=global"));
  assert.ok(!JSON.stringify(await response.json()).includes(accessToken));
});

test("sensitive account requests reauthenticate and put only the server key on the privileged request", async () => {
  const { calls, provider } = fixture();
  const login = await send("login", { email, password: currentPassword }, provider);
  const Cookie = cookieFrom(login);
  const operation = "00000000-0000-4000-8000-000000000006";
  const invalid = await send("data-request", { operation, kind: "closure", currentPassword }, provider, env, { Cookie });
  assert.equal(invalid.status, 400);
  const close = await send("data-request", { operation, kind: "closure", confirmed: true, currentPassword }, provider, env, { Cookie });
  assert.equal(close.status, 200);
  assert.match(close.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal((await close.json()).requestId, operation);
  const rpc = calls.find(call => call.endpoint === "/rest/v1/rpc/la_request_member_data");
  assert.deepEqual(rpc.body, { subject: memberId, operation, request_kind: "closure" });
  assert.equal(rpc.headers.get("apikey"), env.LA_SUPABASE_SECRET_KEY);
  assert.ok(calls.some(call => call.endpoint === "/auth/v1/logout?scope=global"));
});

test("sessions retain their original deadline on refresh and cannot be used on a different host", async () => {
  const deadline = Math.ceil(Date.now() / 1e3) + 1200;
  const codec = await sessionCodec(env.LA_MEMBER_SESSION_KEY, origin);
  const check = (await codec.write({ access_token: accessToken, refresh_token: refreshToken, expires_at: 10 }, deadline)).split(";")[0];
  const record = await codec.read(new Request(origin, { headers: { Cookie: check } }));
  assert.equal(record.until, deadline);
  const wrongCodec = await sessionCodec(env.LA_MEMBER_SESSION_KEY, "https://another.example.test");
  assert.equal(await wrongCodec.read(new Request(origin, { headers: { Cookie: check } })), null);
  const { calls, provider } = fixture();
  const viewed = await send("session", null, provider, env, { Cookie: check });
  assert.equal(viewed.status, 200);
  assert.ok(calls.some(call => call.endpoint === "/auth/v1/token?grant_type=refresh_token"));
  const refreshed = await codec.read(new Request(origin, { headers: { Cookie: cookieFrom(viewed) } }));
  assert.equal(refreshed.until, deadline);
});

test("account pages are bilingual and excluded from standard builds and indexing", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "la-member-pages-"));
  try {
    await buildMemberAccounts({ preview: true, output });
    const english = await readFile(path.join(output, "account", "index.html"), "utf8");
    const italian = await readFile(path.join(output, "it", "account", "index.html"), "utf8");
    assert.match(english, /name="robots" content="noindex,nofollow"/);
    assert.match(italian, /Crea un account/);
    assert.match(italian, /autocomplete="one-time-code"/);
    await buildMemberAccounts({ output });
    await assert.rejects(readFile(path.join(output, "account", "index.html")), { code: "ENOENT" });
    await assert.rejects(readFile(path.join(output, "it", "account", "index.html")), { code: "ENOENT" });
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
