import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";

const source = (await Promise.all(["worker.mjs", "account-worker.mjs"].map(file =>
  readFile(new URL(file, import.meta.url), "utf8")))).join("\n");
const {handleSandboxAccount, handleMembership} = await import("data:text/javascript;base64," +
  Buffer.from(source + "\nexport {handleSandboxAccount,handleMembership};").toString("base64"));

test("verified account, purchase gate, password change and password reset", async t => {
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
    if (action === "verify") emailConfirmed = true;
    if (action === "token" || action === "verify") {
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
  assert.equal((await account("signup", credentials)).headers.has("Set-Cookie"), false);
  assert.equal((await account("signin", credentials)).status, 403);
  const checkout = request("/api/membership/checkout",{plan:"pass"});
  assert.equal((await handleMembership(checkout, env, new URL(checkout.url))).status, 401);
  const confirmation = await account("verify", {email:user.email,code:"123456"});
  assert.equal(confirmation.status, 200);
  const setCookie = confirmation.headers.get("Set-Cookie");
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Lax/);
  assert.doesNotMatch(await confirmation.text(), /header\.payload/);
  const cookie = setCookie.split(";")[0];
  assert.equal((await (await account("status", null, cookie)).json()).email, user.email);
  assert.equal((await account("password", {currentPassword:credentials.password,password:"new-sandbox-password"}, cookie)).status, 200);
  assert.equal(calls.at(-2).data.password, "new-sandbox-password");
  assert.equal((await account("forgot", {email:user.email})).status, 200);
  const reset = await account("reset", {email:user.email,code:"654321",password:"reset-sandbox-password"});
  assert.equal(reset.status, 200);
  assert.equal(calls.at(-3).data.type, "recovery");
  assert.match(reset.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal((await account("signout", {}, cookie)).status, 200);
});
