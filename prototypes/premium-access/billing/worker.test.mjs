import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import test from "node:test";

const source = (await Promise.all(["worker.mjs", "account-worker.mjs"].map(file =>
  readFile(new URL(file, import.meta.url), "utf8")))).join("\n");
const {handleMembership, accessForTool} = await import("data:text/javascript;base64," +
  Buffer.from(source + "\nexport {handleMembership, accessForTool};").toString("base64"));

test("sandbox checkout, membership grants, and fixed-term annual access and legacy reconciliation", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(await readFile(new URL("./drizzle/0000_sandbox_membership.sql", import.meta.url), "utf8"));
  db.exec(await readFile(new URL("./drizzle/0001_sandbox_credential.sql", import.meta.url), "utf8"));
  db.exec(await readFile(new URL("./drizzle/0002_checkout_lock_and_newsletter.sql", import.meta.url), "utf8"));
  db.exec(await readFile(new URL("./drizzle/0003_sandbox_member_profile.sql", import.meta.url), "utf8"));
  db.exec(await readFile(new URL("./drizzle/0005_pilot_operations.sql", import.meta.url), "utf8"));
  db.exec(await readFile(new URL("./drizzle/0006_complimentary_pass.sql", import.meta.url), "utf8"));
  const prepare = sql => ({
    bind(...params) {
      const query = db.prepare(sql);
      return {
        run: async () => ({meta: query.run(...params)}),
        all: async () => ({results: query.all(...params)}),
        first: async () => query.get(...params) ?? null
      };
    }
  });
  const env = {
    DB: {prepare, batch: list => Promise.all(list.map(query => query.run()))},
    STRIPE_SANDBOX_KEY: ["rk", "test", "fixture"].join("_"),
    STRIPE_SANDBOX_PASS_PRICE: "price_pass",
    STRIPE_SANDBOX_ANNUAL_PRICE: "price_annual",
    STRIPE_SANDBOX_LEGACY_ANNUAL_PRICE: "price_legacy_annual",
    BILLING_SANDBOX_ADMIN_EMAIL: "owner@example.test"
  };
  const now = Math.floor(Date.now() / 1000);
  const sessions = new Map();
  let processed = 0;
  let priceFailure;
  let recurringPrice = false;
  let legacyCharge;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (new URL(url).origin === "https://example.supabase.co") {
      assert.equal(new URL(url).pathname, "/auth/v1/user");
      assert.equal(init.headers.Authorization, "Bearer header.payload.fixture");
      return Response.json({id:"expiry-member", email:"expiry@example.test", email_confirmed_at:"2026-12-10"});
    }
    assert.equal(init.redirect, "manual");
    assert.equal(new URL(url).origin, "https://api.stripe.com");
    const path = new URL(url).pathname;
    if (path.startsWith("/v1/prices/")) {
      if (priceFailure === 302) return Response.redirect("https://example.org/", 302);
      if (priceFailure) return Response.json({error:{message:"unsafe provider response"}}, {status:priceFailure});
      const id = path.split("/").at(-1);
      const annual = id === "price_annual";
      return Response.json({id, livemode: false, active: true, currency: "gbp", unit_amount: annual ? 3999 : 999,
        type: annual && recurringPrice ? "recurring" : "one_time", recurring: annual && recurringPrice ? {interval: "year", interval_count: 1} : null});
    }
    if (path === "/v1/checkout/sessions") {
      assert.equal(init.body.get("mode"), "payment");
      assert.equal(init.body.get("automatic_tax[enabled]"), "false");
      assert.equal(init.body.has("payment_method_types[0]"), false);
      const id = `cs_test_fixture${++processed}`;
      const session = {id, livemode: false, status: "open", payment_status: "unpaid", mode: init.body.get("mode"),
        client_reference_id: init.body.get("client_reference_id"),
        metadata: {plan: init.body.get("metadata[plan]"), price: init.body.get("metadata[price]")},
        url: `https://checkout.stripe.com/${id}`};
      sessions.set(id, session);
      return Response.json(session);
    }
    if (path.endsWith("/expire")) {
      const session = sessions.get(path.split("/").at(-2));
      session.status = "expired";
      return Response.json(session);
    }
    if (path.startsWith("/v1/checkout/sessions/")) return Response.json(sessions.get(path.split("/").at(-1)));
    if (path === "/v1/payment_intents/pi_annual") {
      assert.equal(new URL(url).searchParams.get("expand[0]"), "latest_charge");
      return Response.json({livemode:false, latest_charge:legacyCharge});
    }
    assert.fail("Unexpected Stripe call " + path);
  });
  const origin = "https://sandbox.example";
  const call = async (path = "", payload, identity = "owner", runtime = env, requestOrigin = origin) => {
    const url = new URL("/api/membership" + path, origin);
    const headers = {"oai-authenticated-user-id": identity, "oai-authenticated-user-email": identity + "@example.test",
      Origin: requestOrigin, "Content-Type": "application/json"};
    const response = await handleMembership(new Request(url, {
      headers, method: payload ? "POST" : "GET", body: payload ? JSON.stringify(payload) : undefined
    }), runtime, url);
    return {status: response.status, ...await response.json()};
  };
  assert.equal((await call("", null, "")).status, 401);
  assert.equal((await call("/grant", {access: "premium", days: 7}, "owner", env, "https://other.example")).status, 403);
  assert.equal((await call("/checkout", {plan: "pass"}, "owner", {...env, STRIPE_SANDBOX_KEY: ["sk", "live", "fixture"].join("_")})).status, 503);
  assert.equal(processed, 0);
  assert.equal((await call("/checkout", {plan: "pass"})).status, 200);
  assert.equal((await call("/checkout", {plan: "pass"})).status, 200);
  assert.equal(processed, 1);
  assert.match((await call("/checkout", {plan:"annual"})).error, /checkout for Explorer Pass is already open/i);
  assert.equal(processed, 1);
  assert.equal((await call("?checkout=cs_test_fixture1", null, "someone-else")).status, 404);
  assert.equal((await call("?checkout=cs_test_fixture1")).membership.tier, "free");
  const pass = sessions.get("cs_test_fixture1");
  Object.assign(pass, {status: "complete", payment_status: "paid", payment_intent: {latest_charge:
    {livemode: false, paid: true, captured: true, amount: 999, currency: "gbp", created: now}}});
  assert.deepEqual((await call()).membership, {tier:"premium", source:"stripe", plan:"pass", expiresAt:now+30*86400});
  assert.equal((await call("/grant", {access: "free", days: 1})).status, 200);
  assert.equal((await call()).membership.tier, "free");
  assert.match((await call("/checkout", {plan:"annual"})).error, /already have.*Explorer Pass/);
  assert.equal(processed, 1);
  await call("/grant", {access: "clear"});
  assert.equal((await call()).membership.plan, "pass");
  pass.payment_intent.latest_charge.refunded = true;
  const refunded = await call();
  assert.equal(refunded.membership.tier, "free");
  assert.deepEqual(refunded.billing.find(payment => payment.plan === "pass"),
    {plan: "pass", status: "refunded", active: false, paidAt:now});
  await call("/grant", {access: "premium", days: 7});
  assert.equal((await call()).membership.source, "grant");
  assert.equal((await call("", null, "someone-else")).membership.tier, "free");
  db.prepare("UPDATE billing_override SET expires_at = ?").run(now - 1);
  assert.equal((await call()).membership.tier, "free");

  recurringPrice = true;
  assert.match((await call("/checkout", {plan:"annual"})).error, /price does not match/);
  recurringPrice = false;
  assert.equal((await call("/checkout", {plan: "annual"})).status, 200);
  const annual = sessions.get("cs_test_fixture2");
  const paidAt = Date.UTC(2024, 1, 29, 12) / 1000;
  const charge = {created: paidAt, livemode: false, paid: true, captured: true, amount: 3999, currency: "gbp"};
  Object.assign(annual, {status: "complete", payment_status: "paid", payment_intent: {latest_charge: charge}});
  const expired = (await call()).billing.find(payment => payment.plan === "annual");
  assert.equal(expired.status, "expired");
  assert.equal(expired.expiresAt, Date.UTC(2025, 1, 28, 12) / 1000);
  charge.created = now;
  assert.equal((await call()).membership.plan, "annual");
  assert.match((await call("/checkout", {plan:"pass"})).error, /already have.*Explorer Annual/);
  assert.equal((await call("/portal", {})).status, 405);

  legacyCharge = {...charge};
  Object.assign(annual, {mode:"subscription", metadata: {plan:"annual", price:"price_legacy_annual"}, subscription: {
    livemode: false, status: "active", cancel_at_period_end: true, latest_invoice: {id:"in_annual", status:"paid", payments:{data:[
      {invoice:"in_annual", livemode:false, status:"paid", is_default:true, payment:{payment_intent:"pi_annual"}}
    ]}},
    items: {data:[{price:{id:"price_legacy_annual"},current_period_end:now+30*86400}]}
  }});
  assert.equal((await call()).membership.expiresAt, now+30*86400);
  legacyCharge.refunded = true;
  const adminRefund = (await call("/admin")).members.find(member => member.billing.some(payment => payment.plan === "annual"));
  assert.equal(adminRefund.membership.tier, "free");
  assert.deepEqual(adminRefund.billing.find(payment => payment.plan === "annual"), {
    plan:"annual", status:"refunded", paymentStatus:"refunded", active:false, paidAt:now, customerEmail:null, paymentIntent:null, startedAt:adminRefund.billing.find(payment => payment.plan === "annual").startedAt
  });
  legacyCharge.refunded = false;
  annual.subscription.status = "canceled";
  assert.deepEqual((await call()).billing.find(payment => payment.plan === "annual"),
    {plan: "annual", status: "cancelled", active: false});
  annual.subscription.items.data[0].current_period_end = now - 1;
  assert.equal((await call()).membership.tier, "free");
  assert.equal(db.prepare("SELECT count(*) AS total FROM billing_override_audit").get().total, 3);

  const competing = await Promise.all([
    call("/checkout", {plan:"pass"}, "parallel-owner"),
    call("/checkout", {plan:"annual"}, "parallel-owner")
  ]);
  assert.deepEqual(competing.map(result => result.status).sort(), [200, 409]);

  assert.deepEqual((await call()).newsletter, {optedIn:false,updatedAt:null});
  assert.equal((await call("/newsletter", {optedIn:"true"})).status, 400);
  assert.equal((await call("/newsletter", {optedIn:true})).optedIn, true);
  assert.ok((await call()).newsletter.updatedAt);
  assert.equal((await call("", null, "another-member")).newsletter.optedIn, false);
  assert.equal((await call("/newsletter", {optedIn:false})).status, 200);
  assert.equal((await call()).newsletter.optedIn, false);

  assert.equal((await call("/admin", null, "someone-else")).status, 403);
  assert.equal((await call("/profile", {name:"  Example Member ", email:"untrusted@example.test"})).email, "owner@example.test");
  assert.equal((await call()).profile.name, "Example Member");
  assert.equal((await call("", null, "someone-else")).profile.name, "");
  assert.equal((await call("/admin?after=bad-cursor")).status, 400);
  const adminPage = await call("/admin");
  const owned = adminPage.members.find(member => member.accountEmail === "owner@example.test");
  assert.equal(owned.name, "Example Member");
  assert.equal(owned.billing.length, 2);
  pass.customer_details = {email:"historical-stripe@example.test", name:"Historical Stripe Buyer"};
  const managedEnv = {...env, AUTH_SANDBOX_URL:"https://example.supabase.co",
    AUTH_SANDBOX_PUBLISHABLE_KEY:"sb_publishable_fixture"};
  const managedAdmin = await call("/admin", null, "owner", managedEnv);
  const historical = managedAdmin.members.find(member => member.id === owned.id);
  assert.equal(historical.historicalOwner, true);
  assert.equal(historical.accountEmail, null);
  assert.deepEqual(historical.stripeEmails, ["historical-stripe@example.test"]);
  assert.equal(historical.billing.find(payment => payment.plan === "pass").customerEmail, "historical-stripe@example.test");
  assert.equal(historical.name, "Historical Stripe Buyer");
  assert.ok(!JSON.stringify(adminPage).includes("checkout.stripe.com"));
  for (let i = 0; i < 12; i++) await call("/profile", {name:"Member " + i}, "member-"+i);
  const first = await call("/admin");
  const second = await call("/admin?after="+first.next);
  assert.equal(first.members.length, 10);
  assert.ok(second.members.length > 0 && second.members.every(m => !first.members.some(x => x.id === m.id)));

  const managed = {...env, AUTH_SANDBOX_URL:"https://example.supabase.co",
    AUTH_SANDBOX_PUBLISHABLE_KEY:"sb_publishable_fixture"};
  const expiryMembership = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("supabase:expiry-member"))).toString("hex");
  const expirySession = "cs_test_expiry";
  db.prepare("INSERT INTO billing_checkout (member_id, plan, attempt_id, started_at, session_id) VALUES (?, ?, ?, ?, ?)")
    .run(expiryMembership, "pass", "expiry-attempt", now, expirySession);
  sessions.set(expirySession, {...pass, client_reference_id:expiryMembership, payment_intent:{latest_charge:
    {...pass.payment_intent.latest_charge, refunded:false}}});
  let cookie = "__Host-la_sandbox_account=header.payload.fixture";
  async function expiryCall(path, data, platformEmail = "owner@example.test") {
    const url = new URL("/api/membership" + path, origin);
    return handleMembership(new Request(url, {
      method:data ? "POST" : "GET", body:data ? JSON.stringify(data) : undefined,
      headers:{Cookie:cookie, Origin:origin, "Content-Type":"application/json",
        "oai-authenticated-user-id":"owner", "oai-authenticated-user-email":platformEmail}
    }), managed, url);
  }
  assert.equal((await expiryCall("/expiry-test", {action:"start"}, "other@example.test")).status, 403);
  const start = await expiryCall("/expiry-test", {action:"start"});
  assert.equal(start.status, 200);
  cookie += "; " + start.headers.get("Set-Cookie").split(";")[0];
  const beforeExpiry = await (await expiryCall("")).json();
  assert.equal(beforeExpiry.membership.tier, "premium");
  const clock = t.mock.method(Date, "now", () => beforeExpiry.expiryTest.expiresAt * 1000);
  try {
    const afterExpiry = await (await expiryCall("")).json();
    assert.equal(afterExpiry.membership.tier, "free");
    assert.equal(afterExpiry.billing[0].status, "expired");
    assert.equal(afterExpiry.purchaseBlocked, false);
    assert.equal((await expiryCall("/checkout", {plan:"pass"})).status, 409);
    assert.match((await expiryCall("/expiry-test", {action:"clear"})).headers.get("Set-Cookie"), /Max-Age=0/);
    cookie = cookie.split(";")[0];
    const restored = await (await expiryCall("")).json();
    assert.equal(restored.membership.expiresAt, now + 30 * 86400);
    assert.equal((await expiryCall("/community", {profile:"https://facebook.com/example.fixture"}, "visitor@example.test")).status, 200);
    assert.equal((await expiryCall("/community-review", {member:expiryMembership, status:"approved"}, "visitor@example.test")).status, 403);
    assert.equal((await expiryCall("/community-review", {member:expiryMembership, status:"approved"})).status, 200);
    assert.equal((await (await expiryCall("")).json()).community, "approved");
    const toolRequest = new Request(origin + "/data/bookshops.json", {headers:{
      Cookie:cookie,"oai-authenticated-user-id":"visitor", "oai-authenticated-user-email":"visitor@example.test"
    }});
    assert.equal((await accessForTool(toolRequest, managed)).tier, "premium");
    assert.equal((await expiryCall("/grant", {member:expiryMembership,access:"free",minutes:2},"visitor@example.test")).status, 403);
    assert.equal((await expiryCall("/grant", {member:expiryMembership,access:"free",minutes:2})).status, 200);
    assert.equal((await accessForTool(toolRequest, managed)).tier, "free");
    assert.equal((await expiryCall("/grant", {member:expiryMembership,access:"clear"})).status, 200);
    const visitor = await (await expiryCall("","", "visitor@example.test")).json();
    assert.equal(visitor.membership.tier,"premium"); // no Checkout return query needed
    sessions.get(expirySession).payment_intent.latest_charge.refunded = true;
    assert.equal((await expiryCall("/checkout",{plan:"pass"},"visitor@example.test")).status,200);
    assert.equal((await expiryCall("/checkout",{plan:"annual"},"visitor@example.test")).status,409);
    assert.equal((await expiryCall("/cancel-checkout",{},"visitor@example.test")).status,200);
    assert.equal((await expiryCall("/checkout",{plan:"annual"},"visitor@example.test")).status,200);
    assert.equal((await (await expiryCall("")).json()).billing.some(payment=>payment.status==="refunded"),true);
  } finally {
    clock.mock.restore();
  }

  const gift = {action:"grant", email:" EXPIRY@example.test ", minutes:30};
  assert.equal((await expiryCall("/complimentary", gift, "visitor@example.test")).status, 403);
  const awarded = await expiryCall("/complimentary", gift);
  assert.equal(awarded.status, 200);
  const {expiresAt} = await awarded.json();
  const gifted = await (await expiryCall("")).json();
  assert.deepEqual(gifted.membership, {tier:"premium",source:"complimentary",expiresAt});
  assert.equal((await expiryCall("/checkout",{plan:"pass"})).status,409);
  const toolRequest = new Request(origin + "/data/bookshops.json",{headers:{Cookie:cookie}});
  assert.equal((await accessForTool(toolRequest,managed)).tier,"premium");
  const clockAtEnd = t.mock.method(Date,"now",()=>expiresAt*1000);
  assert.equal((await accessForTool(toolRequest,managed)).tier,"free");
  clockAtEnd.mock.restore();
  await expiryCall("/complimentary",{action:"revoke",email:gift.email});
  assert.equal((await accessForTool(toolRequest,managed)).tier,"free");

  const setup = {...env, STRIPE_SANDBOX_KEY: undefined, BILLING_SANDBOX_WRAPPING_KEY: "a1".repeat(32), BILLING_SANDBOX_ADMIN_EMAIL:"setup-owner@example.test"};
  const candidate = ["rk", "test", "A".repeat(24)].join("_");
  const before = await call("", null, "setup-owner", setup);
  assert.equal(before.configured, false);
  assert.equal(before.canConnect, true);
  assert.equal((await call("/connect", {key: candidate}, "setup-owner", setup, "https://other.example")).status, 403);
  assert.equal((await call("/connect", {key: candidate.replace("test", "live")}, "setup-owner", setup)).status, 400);
  for (const [status, expected] of [[302, /could not reach Stripe/], [401, /Stripe rejected this key/],
    [403, /Prices read/], [404, /cannot find the Explorer prices/], [429, /rate-limiting/]]) {
    priceFailure = status;
    const denied = await call("/connect", {key: candidate}, "setup-owner", setup);
    assert.match(denied.error, expected);
    assert.doesNotMatch(denied.error, /unsafe provider response/);
    assert.equal(db.prepare("SELECT count(*) AS total FROM billing_sandbox_credential").get().total, 0);
  }
  priceFailure = undefined;
  assert.equal((await call("/connect", {key: candidate}, "setup-owner", setup)).connected, true);
  const stored = db.prepare("SELECT iv, ciphertext FROM billing_sandbox_credential").get();
  assert.ok(stored.iv && stored.ciphertext && !JSON.stringify(stored).includes(candidate));
  const after = await call("", null, "setup-owner", setup);
  assert.equal(after.configured, true);
  assert.ok(!JSON.stringify(after).includes(candidate));
  assert.equal((await call("", null, "another-member", setup)).configured, false);
  assert.equal((await call("/checkout", {plan:"pass"}, "setup-owner", setup)).status, 200);
  const rotated = ["rk", "test", "B".repeat(24)].join("_");
  assert.equal((await call("/connect", {key: rotated}, "setup-owner", setup)).connected, true);
  assert.notEqual(db.prepare("SELECT ciphertext FROM billing_sandbox_credential").get().ciphertext, stored.ciphertext);
  const shared = {...managed, STRIPE_SANDBOX_KEY:undefined, BILLING_SANDBOX_WRAPPING_KEY:setup.BILLING_SANDBOX_WRAPPING_KEY};
  const sharedAdmin = await call("/admin", null, "owner", shared);
  assert.equal(sharedAdmin.stripeConfigured, true, JSON.stringify({status:sharedAdmin.status,error:sharedAdmin.error}));
  assert.equal((await call("/connect", {key: candidate}, "another-member", shared)).status, 403);
  assert.equal((await call("/connect", {key: rotated}, "owner", shared)).connected, true);
  assert.equal((await call("/admin", null, "owner", shared)).stripeConfigured, true);
});
