import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";

const source = (await Promise.all(["worker.mjs", "account-worker.mjs"].map(file =>
  readFile(new URL(file, import.meta.url), "utf8")))).join("\n");
const {handleSandboxAccount, handleMembership} = await import("data:text/javascript;base64," +
  Buffer.from(source + "\nexport {handleSandboxAccount,handleMembership};").toString("base64"));

test("verified email link, purchase gate, password change and recovery link", async t => {
  const user = {id:"managed-identity", email:"tester@example.test", email_confirmed_at:"2026-12-10T12:00:00Z"};
  const token = "header.payload.signature";
  const calls = [];
  let emailConfirmed = false;
  const env = {
    AUTH_SANDBOX_URL:"https://example.supabase.co",
    AUTH_SANDBOX_PUBLISHABLE_KEY:"sb_publishable_fixture",
    DB:{}
  };
  t.mock.method(globalThis, "fetch", async (address, init) => {
    const url = new URL(address);
    assert.equal(url.origin, "https://example.supabase.co");
    assert.equal(init.redirect, "manual");
    const action = url.pathname.split("/").at(-1);
    const data = init.body ? JSON.parse(init.body) : null;
    calls.push({action, data});
    if (action === "signup" || action === "recover") {
      assert.equal(url.searchParams.get("redirect_to"), "https://preview.example/account/");
      assert.match(data.code_challenge, /^[A-Za-z0-9_-]{43}$/);
      assert.equal(data.code_challenge_method, "s256");
    }
    if (url.searchParams.get("grant_type") === "pkce") {
      assert.match(data.code_verifier, /^[A-Za-z0-9_-]{43}$/);
      emailConfirmed = true;
    }
    if (action === "token") {
      return Response.json({user:emailConfirmed ? user : {...user,email_confirmed_at:null},access_token:token,expires_in:3600});
    }
    if (action === "user" && !data) return Response.json(user);
    return Response.json({});
  });
  const origin = "https://preview.example";
  const credentials = {email:user.email,password:"sandbox-passphrase-example"};
  const request = (path, data, cookie, inputOrigin=origin) => new Request(origin+path, {
    method:data ? "POST" : "GET",
    headers:{Origin:inputOrigin, "Content-Type":"application/json", Cookie:cookie || "", "oai-authenticated-user-id":"preview-owner"},
    body:data ? JSON.stringify(data) : undefined
  });
  async function account(action, data, cookie, inputOrigin) {
    const req = request("/api/account/"+action, data, cookie, inputOrigin);
    return handleSandboxAccount(req, env, new URL(req.url));
  }
  assert.equal((await account("signup", credentials, null, "https://other.example")).status, 403);
  const cookieOf = (response, name) => response.headers.getSetCookie().find(cookie => cookie.startsWith(name + "="))?.split(";")[0];
  const signup = await account("signup", credentials);
  const pendingSignup = cookieOf(signup, "__Host-la_sandbox_email_link");
  assert.match(pendingSignup, /signup\.[A-Za-z0-9_-]{43}$/);
  assert.equal(cookieOf(signup, "__Host-la_sandbox_account"), undefined);
  assert.equal((await account("signin", credentials)).status, 403);
  const checkout = request("/api/membership/checkout",{plan:"pass"});
  assert.equal((await handleMembership(checkout, env, new URL(checkout.url))).status, 401);
  const linkCode = {code:"sandbox-link-code-123456"};
  assert.equal((await account("email-link", linkCode)).status, 400);
  const confirmation = await account("email-link", linkCode, pendingSignup);
  assert.equal(confirmation.status, 200);
  const setCookie = confirmation.headers.getSetCookie()[0];
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Lax/);
  assert.doesNotMatch(await confirmation.text(), /header\.payload/);
  const cookie = setCookie.split(";")[0];
  assert.equal((await (await account("status", null, cookie)).json()).email, user.email);
  assert.equal((await account("password", {currentPassword:credentials.password,password:"new-sandbox-password"}, cookie)).status, 200);
  assert.equal(calls.at(-2).data.password, "new-sandbox-password");
  const forgot = await account("forgot", {email:user.email});
  const pendingReset = cookieOf(forgot, "__Host-la_sandbox_email_link");
  assert.match(pendingReset, /forgot\.[A-Za-z0-9_-]{43}$/);
  const recoveryLink = await account("email-link", linkCode, pendingReset);
  assert.equal((await recoveryLink.json()).recovery, true);
  const recoveryCookie = cookieOf(recoveryLink, "__Host-la_sandbox_recovery");
  assert.match(recoveryCookie, /header\.payload\.signature/);
  assert.equal((await (await account("status", null, recoveryCookie)).json()).email, null);
  const accountOnlyCheckout = request("/api/membership/checkout",{plan:"pass"},recoveryCookie);
  assert.equal((await handleMembership(accountOnlyCheckout, env, new URL(accountOnlyCheckout.url))).status, 401);
  assert.equal((await account("reset", {password:"reset-sandbox-password"}, cookie)).status, 403);
  const reset = await account("reset", {password:"reset-sandbox-password"}, recoveryCookie);
  assert.equal(reset.status, 200);
  assert.equal(calls.at(-2).data.password, "reset-sandbox-password");
  assert.match(reset.headers.get("Set-Cookie"), /Max-Age=0/);
  const logout = await account("signout", {}, cookie);
  assert.equal(logout.status, 200);
  assert.equal(calls.at(-1).action, "logout");
  assert.equal(logout.headers.getSetCookie().length, 3);
  assert.ok(logout.headers.getSetCookie().every(value => value.includes("Max-Age=0")));
  assert.equal((await (await account("status")).json()).email, null);
});
