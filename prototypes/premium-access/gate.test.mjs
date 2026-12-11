import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gzipSync} from "node:zlib";
import test from "node:test";

const assets = {"/":["text/html", gzipSync("<h1>Customer tools</h1>").toString("base64")],
  "/admin/":["text/html",gzipSync("<h1>Owner dashboard</h1>").toString("base64")]};
const source = `const ASSETS = ${JSON.stringify(assets)};\n` + (await Promise.all([
  "billing/worker.mjs", "billing/account-worker.mjs", "preview-worker.mjs"
].map(file => readFile(new URL(file, import.meta.url),"utf8")))).join("\n");
const {default:worker} = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const origin = "https://sandbox.example";
const env = {LA_PILOT_PASSWORD:"a".repeat(32), BILLING_SANDBOX_ADMIN_EMAIL:"owner@example.test", DB:{},
  AUTH_SANDBOX_URL:"https://example.supabase.co", AUTH_SANDBOX_PUBLISHABLE_KEY:"sb_publishable_fixture"};

test("testers can use the sandbox without a ChatGPT identity and cannot enter owner routes", async () => {
  const get = (path, cookie, runtime = env) => worker.fetch(new Request(origin + path, {headers: cookie ? {Cookie:cookie} : {}}), runtime);
  const login = (password, next = "/", requestOrigin = origin) => worker.fetch(new Request(origin + "/pilot-entry/", {
    method:"POST", headers:{Origin:requestOrigin}, body:new URLSearchParams({password,next:encodeURIComponent(next)})
  }),env);
  assert.equal((await get("/",undefined,{})).status,503);
  assert.equal((await get("/")).headers.get("Location"),"/pilot-entry/?next=%2F");
  assert.equal((await get("/api/account/status")).status,401);
  assert.equal((await login("wrong")).status,401);
  assert.equal((await login(env.LA_PILOT_PASSWORD,"/","https://other.example")).status,403);
  assert.equal((await login(env.LA_PILOT_PASSWORD,"//other.example/")).headers.get("Location"),"/");
  const entry = await login(env.LA_PILOT_PASSWORD,"/?sample=1");
  assert.equal(entry.status,303);
  assert.equal(entry.headers.get("Location"),"/?sample=1");
  assert.match(entry.headers.get("Set-Cookie"),/HttpOnly; Secure; SameSite=Lax/);
  const cookie = entry.headers.get("Set-Cookie").split(";")[0];
  assert.match(await (await get("/",cookie)).text(),/Customer tools/);
  assert.deepEqual(await (await get("/api/account/status",cookie)).json(),{configured:true,email:null,recovery:false});
  assert.equal((await get("/api/membership",cookie)).status,401); // LA login remains necessary
  assert.equal((await get("/",cookie.slice(0,-1) + "x")).status,303);
  assert.equal((await get("/",cookie,{...env,LA_PILOT_PASSWORD:"b".repeat(32)})).status,303);
  for (const path of ["/admin/","/admin/support/","/membership/admin/","/api/membership/admin","/api/membership/connect","/api/membership/grant"]) {
    assert.equal((await get(path,cookie)).status,403,path);
  }
  const owner = await worker.fetch(new Request(origin + "/admin/",{headers:{
    "oai-authenticated-user-id":"owner-fixture","oai-authenticated-user-email":"owner@example.test"
  }}),env);
  assert.match(await owner.text(),/Owner dashboard/);
});
