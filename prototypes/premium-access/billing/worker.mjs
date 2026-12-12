const membershipPlans = {
  pass: {price: "STRIPE_SANDBOX_PASS_PRICE", amount: 999, name: "Explorer Pass"},
  annual: {price: "STRIPE_SANDBOX_ANNUAL_PRICE", amount: 3999, name: "Explorer Annual"}
};
const billingDay = 86400;
const expiryTestCookie = "__Host-la_sandbox_expiry_test";
const expiryTestDuration = 120;
const expiryTestLifetime = 1800;
const billingError = (message, status) => Object.assign(new Error(message), {status});
const billingJSON = (value, status = 200) => Response.json(value, {status, headers: {"Cache-Control": "private, no-store"}});
const billingId = (prefix, value) => typeof value === "string" && new RegExp(`^${prefix}_[a-zA-Z0-9_]+$`).test(value);

function sandboxStripeReady(env) {
  return /^(sk|rk)_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SANDBOX_KEY || "") &&
    Object.values(membershipPlans).every(plan => billingId("price", env[plan.price]));
}

async function sandboxStripe(env, path, data, idempotencyKey) {
  if (!sandboxStripeReady(env)) throw billingError("Stripe Sandbox is awaiting configuration.", 503);
  const headers = {Authorization: `Bearer ${env.STRIPE_SANDBOX_KEY}`, "Stripe-Version": "2026-11-18.endive"};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (data) headers["Content-Type"] = "application/x-www-form-urlencoded";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response;
  let result;
  try {
    response = await fetch(`https://api.stripe.com/v1/${path}`, {
      method: data ? "POST" : "GET", headers, body: data ? new URLSearchParams(data) : undefined,
      signal: controller.signal, redirect: "manual"
    });
    // Older Workers runtimes reject redirect: "error". Reject redirects explicitly
    // to keep the Stripe credential on the original HTTPS host.
    if (response.status >= 300 && response.status < 400) {
      console.warn("Stripe Sandbox rejected redirect", response.status);
      throw new Error("Unexpected redirect");
    }
    result = await response.json();
  } catch (error) {
    console.warn("Stripe Sandbox transport failed", error instanceof Error ? error.name : "UnknownError");
    throw billingError("The sandbox could not reach Stripe. Try again shortly.", 502);
  } finally {
    clearTimeout(timeout);
  }
  if (response.ok && result?.livemode !== true) return result;

  // Stripe error messages can contain credential fragments. Only report known status codes.
  const resource = path.split("/")[0];
  console.warn("Stripe Sandbox rejected request", resource, response.status);
  if (response.status === 401) {
    throw billingError("Stripe rejected this key. Copy the full restricted test key from the London Advanced Sandbox and try again.", 422);
  }
  if (response.status === 403) {
    const detail = resource === "prices" ? "Enable Prices read access for this restricted test key in Stripe." :
      "Check the restricted test key permissions for this operation in Stripe.";
    throw billingError(`Stripe denied access. ${detail}`, 403);
  }
  if (response.status === 404 && resource === "prices") {
    throw billingError("This key cannot find the Explorer prices. Use a key from the London Advanced Sandbox where those prices were created.", 422);
  }
  if (response.status === 429) throw billingError("Stripe is rate-limiting sandbox requests. Wait a moment and retry.", 503);
  throw billingError("Stripe Sandbox could not complete the request. Try again shortly.", 502);
}

async function sandboxWrappingKey(env, usage) {
  const secret = env.BILLING_SANDBOX_WRAPPING_KEY || "";
  if (!/^[0-9a-f]{64}$/.test(secret)) return null;
  const raw = Uint8Array.from(secret.match(/../g), byte => Number.parseInt(byte, 16));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [usage]);
}

const sandboxCredentialData = member => new TextEncoder().encode("la-stripe-sandbox:" + member);
const sandboxBase64 = bytes => btoa(String.fromCharCode(...bytes));
const sandboxUnbase64 = encoded => Uint8Array.from(atob(encoded), character => character.charCodeAt(0));

async function readSandboxCredential(env, member) {
  const key = await sandboxWrappingKey(env, "decrypt");
  if (!key) return null;
  const row = await env.DB.prepare("SELECT iv, ciphertext FROM billing_sandbox_credential WHERE member_id = ?").bind(member).first();
  if (!row) return null;
  try {
    const bytes = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: sandboxUnbase64(row.iv), additionalData: sandboxCredentialData(member)
    }, key, sandboxUnbase64(row.ciphertext));
    return new TextDecoder().decode(bytes);
  } catch {
    throw billingError("The saved Sandbox key could not be read. Connect it again.", 503);
  }
}

// The prior hosted sandbox only allowed the owner to save a key. New writes to
// this store are owner-only, and sharing fails closed if its provenance is ambiguous.
async function pilotStripeEnvironment(env, ownerId = null) {
  if (env.STRIPE_SANDBOX_KEY || !env.BILLING_SANDBOX_WRAPPING_KEY) return env;
  const key = await readSandboxCredential(env, "pilot");
  if (key) return {...env, STRIPE_SANDBOX_KEY: key};
  if (ownerId) {
    const ownerKey = await readSandboxCredential(env, ownerId);
    if (ownerKey) return {...env, STRIPE_SANDBOX_KEY: ownerKey};
  }
  const rows = (await env.DB.prepare("SELECT member_id FROM billing_sandbox_credential LIMIT 2").bind().all()).results;
  if (rows.length !== 1) return env;
  const migratedKey = await readSandboxCredential(env, rows[0].member_id);
  return migratedKey ? {...env, STRIPE_SANDBOX_KEY: migratedKey} : env;
}

async function complimentaryPass(env, email, now) {
  if (!email) return null;
  const pass = await env.DB.prepare("SELECT expires_at FROM billing_complimentary_pass WHERE email = ? AND expires_at > ?")
    .bind(email.trim().toLowerCase(), now).first();
  return pass ? {tier:"premium", source:"complimentary", expiresAt:pass.expires_at} : null;
}

async function accessForTool(request, env) {
  if (!env.DB || !sandboxAccountsReady(env)) return {tier:"free"};
  try {
    const customer = await currentSandboxAccount(request, env);
    if (!customer) return {tier:"free"};
    const member = await sandboxMemberId("supabase:" + customer.id);
    const now = Math.floor(Date.now() / 1000);
    const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(member).first();
    if (override?.expires_at > now) return effectiveMembership(override, [], now);
    const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
    const complimentary = await complimentaryPass(env, customer.email, now);
    if (!rows.some(row => row.session_id)) return complimentary || {tier:"free"};
    const stripe = await pilotStripeEnvironment(env);
    const expiryTest = isSandboxBillingAdmin(env, sandboxMemberEmail(request)) ? readExpiryTest(request, member, now) : null;
    const states = await Promise.allSettled(rows.map(row => checkoutStatus(stripe, member, row, now, expiryTest)));
    return effectiveMembership(null, states.filter(state => state.status === "fulfilled").map(state => state.value), now, complimentary);
  } catch {
    return {tier:"free"};
  }
}

const checkoutRows = "SELECT * FROM billing_checkout WHERE member_id = ?";
const archivedCheckouts = "SELECT * FROM billing_checkout_history WHERE member_id = ? ORDER BY started_at DESC LIMIT 25";

function communityProfile(value) {
  if (typeof value !== "string" || value.length > 250) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["facebook.com", "www.facebook.com"].includes(url.host) ||
      url.username || url.password || url.hash) return null;
    if (url.pathname === "/profile.php" && /^\?id=[0-9]+$/.test(url.search)) return url.href;
    if (!url.search && /^\/[a-zA-Z0-9.]{3,80}\/?$/.test(url.pathname)) return url.href;
  } catch {
    return null;
  }
  return null;
}

async function connectSandboxCredential(env, member, candidate) {
  const key = await sandboxWrappingKey(env, "encrypt");
  if (!key || env.STRIPE_SANDBOX_KEY) throw billingError("Sandbox key setup is unavailable here.", 409);
  if (typeof candidate !== "string" || !/^rk_test_[a-zA-Z0-9]{20,240}$/.test(candidate)) {
    throw billingError("Enter a restricted Stripe Sandbox key beginning with rk_test_.", 400);
  }
  // Verify the key against the exact configured catalogue before storing it.
  await Promise.all(Object.values(membershipPlans).map(plan =>
    verifiedSandboxPrice({...env, STRIPE_SANDBOX_KEY: candidate}, plan)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({
    name: "AES-GCM", iv, additionalData: sandboxCredentialData(member)
  }, key, new TextEncoder().encode(candidate));
  await env.DB.prepare("INSERT INTO billing_sandbox_credential (member_id, iv, ciphertext) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET iv = excluded.iv, ciphertext = excluded.ciphertext")
    .bind(member, sandboxBase64(iv), sandboxBase64(new Uint8Array(ciphertext))).run();
  return billingJSON({connected: true});
}

function stripeURL(url, host) {
  const value = new URL(url);
  if (value.protocol !== "https:" || value.host !== host) throw billingError("Unexpected Stripe Sandbox redirect.", 502);
  return value.href;
}

async function legacyAnnualAccess(env, subscription, price, now) {
  const item = subscription?.items?.data?.find(entry => entry.price?.id === price);
  const expiresAt = Number(item?.current_period_end) || 0;
  const invoice = subscription?.latest_invoice;
  const paid = subscription?.livemode === false && invoice?.status === "paid" && expiresAt > 0;
  if (paid) {
    const payment = invoice.payments?.data?.find(entry =>
      entry.invoice === invoice.id && entry.livemode === false && entry.status === "paid" && entry.is_default);
    const intentId = payment?.payment?.payment_intent;
    if (!billingId("pi", intentId)) throw billingError("The historical Annual invoice payment could not be verified.", 502);
    const query = new URLSearchParams({"expand[0]": "latest_charge"});
    const intent = await sandboxStripe(env, `payment_intents/${intentId}?${query}`);
    const charge = intent.latest_charge;
    if (charge?.livemode !== false || charge.paid !== true || charge.captured !== true ||
        charge.currency !== "gbp" || charge.amount !== membershipPlans.annual.amount) {
      throw billingError("The historical Annual payment could not be verified.", 502);
    }
    if (charge.refunded) return {status: "refunded", paymentStatus: "refunded", active: false, paidAt: charge.created};
    if (charge.disputed) return {status: "inactive", active: false};
  }
  const active = paid && subscription.status === "active" && expiresAt > now;
  if (paid && expiresAt <= now) return {status: "expired", active: false, expiresAt};
  if (subscription?.status === "canceled") return {status: "cancelled", active: false};
  return active ? {status: "paid", active, expiresAt} : {status: "inactive", active: false};
}

function accessEnd(plan, paidAt) {
  if (!Number.isSafeInteger(paidAt) || paidAt <= 0) return 0;
  if (plan === "pass") return paidAt + 30 * billingDay;
  const end = new Date(paidAt * 1000);
  const month = end.getUTCMonth();
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  if (end.getUTCMonth() !== month) end.setUTCDate(0);
  return end.getTime() / 1000;
}

async function checkoutStatus(env, member, row, now, expiryTest = null) {
  if (!row.session_id) return {plan: row.plan, status: "initiated", active: false};
  const plan = membershipPlans[row.plan];
  const legacyPrice = env.STRIPE_SANDBOX_LEGACY_ANNUAL_PRICE;
  const query = new URLSearchParams({"expand[0]": "payment_intent.latest_charge"});
  if (row.plan === "annual" && billingId("price", legacyPrice)) query.set("expand[1]", "subscription.latest_invoice.payments");
  const session = await sandboxStripe(env, `checkout/sessions/${row.session_id}?${query}`);
  const legacy = row.plan === "annual" && session.mode === "subscription" &&
    billingId("price", legacyPrice) && session.metadata?.price === legacyPrice;
  const oneTime = session.mode === "payment" && session.metadata?.price === env[plan.price];
  if (session.livemode !== false || session.client_reference_id !== member ||
      session.metadata?.plan !== row.plan || !(oneTime || legacy)) {
    throw billingError("Checkout did not match this sandbox membership.", 502);
  }
  const info = {
    plan: row.plan, status: session.status, active: false, customer: session.customer, url: legacy ? null : session.url,
    customerName: session.customer_details?.individual_name || session.customer_details?.name || null,
    customerEmail: session.customer_details?.email || null,
    amount: session.amount_total, currency: session.currency, paymentStatus: session.payment_status,
    startedAt: row.started_at, paymentIntent: session.payment_intent?.id || null
  };
  if (session.status !== "complete" || session.payment_status !== "paid") return info;
  if (legacy) return {...info, ...await legacyAnnualAccess(env, session.subscription, legacyPrice, now)};
  const charge = session.payment_intent?.latest_charge;
  const paidUntil = accessEnd(row.plan, charge?.created);
  const expiresAt = expiryTest?.sessionId === row.session_id ? Math.min(paidUntil, expiryTest.expiresAt) : paidUntil;
  const verified = paidUntil > 0 && charge?.livemode === false && charge.paid === true && charge.captured === true &&
    charge.amount === plan.amount && charge.currency === "gbp";
  if (!verified) return {...info, status: "inactive"};
  if (charge.refunded) return {...info, status: "refunded", paymentStatus: "refunded", paidAt: charge.created};
  if (charge.disputed) return {...info, status: "disputed", paymentStatus: "disputed"};
  if (charge.amount_refunded > 0) {
    const active = expiresAt > now;
    return {...info, status: "partially refunded", paymentStatus: "partially refunded", active, expiresAt, paidAt: charge.created, oneTime: true};
  }
  const active = expiresAt > now;
  return {...info, status: active ? "paid" : "expired", active, expiresAt, paidAt: charge.created, oneTime: true};
}

function effectiveMembership(override, payments, now, complimentary = null) {
  if (override?.expires_at > now) {
    return {tier: override.access, source: "grant", expiresAt: override.expires_at};
  }
  const active = payments.filter(payment => payment.active).sort((a, b) => b.expiresAt - a.expiresAt)[0];
  if (complimentary && (!active || complimentary.expiresAt > active.expiresAt)) return complimentary;
  if (!active) return {tier: "free", source: "default"};
  return {tier: "premium", source: "stripe", plan: active.plan, expiresAt: active.expiresAt};
}

async function verifiedSandboxPrice(env, plan) {
  const price = await sandboxStripe(env, `prices/${env[plan.price]}`);
  if (price.livemode !== false || !price.active || price.currency !== "gbp" ||
      price.unit_amount !== plan.amount || price.type !== "one_time" || price.recurring) {
    throw billingError("This Stripe Sandbox price does not match the Explorer plan.", 409);
  }
  return price;
}

function blocksExplorerPurchase(payment) {
  return payment.active || payment.status === "complete";
}

async function withExplorerCheckoutLock(env, member, action) {
  const token = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const lock = await env.DB.prepare(`INSERT INTO billing_checkout_lock VALUES (?, ?, ?)
    ON CONFLICT(member_id) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at
    WHERE billing_checkout_lock.expires_at <= ?
    RETURNING token`).bind(member, token, now + 120, now).first();
  if (!lock) throw billingError("A checkout is already starting. Please try again in a moment.", 409);
  try {
    return await action(now);
  } finally {
    await env.DB.prepare("DELETE FROM billing_checkout_lock WHERE member_id = ? AND token = ?")
      .bind(member, token).run().catch(() => console.warn("Could not release Explorer checkout lock"));
  }
}

function pilotToolReturn(from) {
  const tools = ["/bookshops/", "/charity-shops/", "/markets/", "/day-trips/", "/home/smart-navigation/", "/home/london-by-mood/"];
  return tools.includes(from) ? "&from=" + encodeURIComponent(from) : "";
}

async function createMembershipCheckout(env, member, planName, origin, now, email, from) {
  const plan = membershipPlans[planName];
  if (typeof planName !== "string" || !Object.hasOwn(membershipPlans, planName)) throw billingError("Choose an Explorer plan.", 400);
  const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
  const existing = await Promise.all(rows.filter(row => row.session_id).map(row => checkoutStatus(env, member, row, now)));
  const blocked = existing.find(blocksExplorerPurchase);
  if (blocked) {
    const name = membershipPlans[blocked.plan].name;
    const note = blocked.status === "complete" ? "A payment is still pending." :
      "You can buy another plan once your access ends.";
    throw billingError(`You already have Explorer access or billing in progress with ${name}. ${note}`, 409);
  }
  const open = existing.find(payment => payment.status === "open");
  if (open && open.plan === planName && open.url) return stripeURL(open.url, "checkout.stripe.com");
  if (open) throw billingError(`Checkout for ${membershipPlans[open.plan].name} is already open. Finish it or wait for it to expire before choosing another plan.`, 409);
  const pending = rows.find(row => !row.session_id && row.plan !== planName && now - row.started_at < 3600);
  if (pending) throw billingError(`Checkout for ${membershipPlans[pending.plan].name} may still be starting. Reopen that checkout to check before choosing another plan.`, 409);

  const price = await verifiedSandboxPrice(env, plan);
  const proposed = crypto.randomUUID();
  const query = "SELECT * FROM billing_checkout WHERE member_id = ? AND plan = ?";
  await env.DB.prepare("INSERT OR IGNORE INTO billing_checkout (member_id, plan, attempt_id, started_at) VALUES (?, ?, ?, ?)")
    .bind(member, planName, proposed, now).run();
  let row = await env.DB.prepare(query).bind(member, planName).first();
  // Reuse the same Stripe idempotency key for concurrent clicks and interrupted requests.
  if (row.session_id || now - row.started_at >= 3600) {
    if (row.session_id && typeof sandboxAccountsReady === "function" && sandboxAccountsReady(env)) {
      await env.DB.prepare(`INSERT OR IGNORE INTO billing_checkout_history
        SELECT * FROM billing_checkout WHERE member_id = ? AND plan = ? AND attempt_id = ? AND session_id IS NOT NULL`)
        .bind(member, planName, row.attempt_id).run();
    }
    await env.DB.prepare("UPDATE billing_checkout SET attempt_id = ?, started_at = ?, session_id = NULL WHERE member_id = ? AND plan = ? AND attempt_id = ?")
      .bind(proposed, now, member, planName, row.attempt_id).run();
    row = await env.DB.prepare(query).bind(member, planName).first();
  }
  const session = await sandboxStripe(env, "checkout/sessions", {
    mode: "payment", integration_identifier: "london-advanced-sandbox-krwmxpga",
    "adaptive_pricing[enabled]": "false", "automatic_tax[enabled]": "false", "managed_payments[enabled]": "false",
    "line_items[0][price]": price.id, "line_items[0][quantity]": "1",
    ...(email ? {customer_email: email} : {}),
    client_reference_id: member, "metadata[plan]": planName, "metadata[price]": price.id,
    success_url: `${origin}/membership/?checkout={CHECKOUT_SESSION_ID}${from}`, cancel_url: `${origin}/membership/?cancelled=1${from}`
  }, `la-sandbox-${row.attempt_id}${planName === "annual" ? "-" + price.id : ""}`);
  if (session.livemode !== false || !billingId("cs_test", session.id)) throw billingError("This was not a Stripe Sandbox Checkout session.", 502);
  const redirect = stripeURL(session.url, "checkout.stripe.com");
  const saved = await env.DB.prepare("UPDATE billing_checkout SET session_id = ? WHERE member_id = ? AND plan = ? AND attempt_id = ?")
    .bind(session.id, member, planName, row.attempt_id).run();
  if (saved.meta.changes !== 1) throw billingError("The checkout attempt changed. Try again.", 409);
  return redirect;
}

function sameSandboxOrigin(request, url) {
  return request.headers.get("Origin") === url.origin &&
    request.headers.get("Content-Type")?.split(";")[0].trim() === "application/json";
}

function sandboxMemberEmail(request) {
  return (request.headers.get("oai-authenticated-user-email") || "").trim().toLowerCase();
}

function isSandboxBillingAdmin(env, email) {
  return Boolean(email && email === env.BILLING_SANDBOX_ADMIN_EMAIL?.trim().toLowerCase());
}

async function readSandboxMembers(env, cursor, now, historicalOwnerId, search, pilot) {
  const rows = (await env.DB.prepare(`WITH members AS (
    SELECT member_id FROM billing_member_profile UNION
    SELECT member_id FROM billing_checkout UNION
    SELECT member_id FROM billing_newsletter_preference UNION
    SELECT member_id FROM billing_override
  )
    SELECT members.member_id, p.name, p.email, n.opted_in, n.updated_at AS consent_at,
      g.access, g.expires_at
    FROM members
    LEFT JOIN billing_member_profile p USING (member_id)
    LEFT JOIN billing_newsletter_preference n USING (member_id)
    LEFT JOIN billing_override g USING (member_id)
    WHERE members.member_id > ? AND (? = '' OR instr(lower(coalesce(p.email, '')), ?) > 0
      OR instr(lower(coalesce(p.name, '')), ?) > 0 OR members.member_id = ?)
    ORDER BY members.member_id LIMIT 11`)
    .bind(...(pilot ? [cursor, search, search, search, search] : [cursor, "", "", "", ""])).all()).results;
  const visible = rows.slice(0, 10);
  const members = await Promise.all(visible.map(async row => {
    const checkouts = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(row.member_id).all()).results;
    const latest = checkouts.length;
    const archived = pilot ? (await env.DB.prepare(archivedCheckouts.replace("LIMIT 25", "LIMIT 3")).bind(row.member_id).all()).results : [];
    const community = pilot ? await env.DB.prepare("SELECT profile_url, status, updated_at FROM billing_pilot_community WHERE member_id = ?").bind(row.member_id).first() : null;
    const audit = pilot ? (await env.DB.prepare("SELECT action, expires_at, changed_at FROM billing_override_audit WHERE member_id = ? ORDER BY id DESC LIMIT 5").bind(row.member_id).all()).results : [];
    const payments = await Promise.all([...checkouts, ...archived].map(async checkout => {
      const fallback = {plan: checkout.plan, status: checkout.session_id ? "status unavailable" : "initiated",
        active: false, startedAt: checkout.started_at};
      if (!sandboxStripeReady(env)) return fallback;
      try { return await checkoutStatus(env, row.member_id, checkout, now); } catch { return fallback; }
    }));
    const historicalOwner = row.member_id === historicalOwnerId;
    const customer = payments.find(payment => payment.customerName);
    const stripeEmails = [...new Set(payments.map(payment => payment.customerEmail?.trim().toLowerCase()).filter(Boolean))];
    const unavailable = Boolean(payments.some(payment => payment.status === "status unavailable"));
    const membership = effectiveMembership(row, payments.slice(0, latest), now, pilot ? await complimentaryPass(env, row.email, now) : null);
    if (unavailable && membership.source === "default") {
      membership.tier = "unknown";
    }
    return {
      id: row.member_id, historicalOwner,
      name: (historicalOwner ? customer?.customerName : row.name || customer?.customerName) || null,
      accountEmail: historicalOwner ? null : row.email,
      stripeEmails,
      membership,
      newsletter: {optedIn: row.opted_in === 1, updatedAt: row.consent_at},
      community, audit,
      billing: payments.map(({plan, status, active, amount, currency, paymentStatus, paidAt, expiresAt, customerEmail, paymentIntent, startedAt}) => ({
        plan, status, active, amount, currency, paymentStatus, paidAt, expiresAt, customerEmail, paymentIntent, startedAt
      }))
    };
  }));
  return {members, next: rows.length > visible.length ? visible.at(-1).member_id : null};
}

async function sandboxMemberId(identity) {
  const hashed = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity)));
  return Array.from(hashed, value => value.toString(16).padStart(2, "0")).join("");
}

function readExpiryTest(request, member, now) {
  const value = accountCookieValue(request, expiryTestCookie);
  if (!value) return null;
  const [owner, sessionId, deadline, extra] = value.split(".");
  const expiresAt = Number(deadline);
  if (extra !== undefined || owner !== member || !billingId("cs_test", sessionId) || !Number.isSafeInteger(expiresAt) ||
      expiresAt > now + expiryTestDuration || expiresAt <= now - expiryTestLifetime) return null;
  return {sessionId, expiresAt};
}

function expiryTestResponse(value) {
  const response = billingJSON({ok: true});
  response.headers.set("Set-Cookie", `${expiryTestCookie}=${value}; Max-Age=${value ? expiryTestLifetime : 0}; Path=/; HttpOnly; Secure; SameSite=Lax`);
  return response;
}

async function handleMembership(request, env, url) {
  try {
    const identity = request.headers.get("oai-authenticated-user-id");
    const managed = typeof sandboxAccountsReady === "function" && sandboxAccountsReady(env);
    if (!identity && !managed) throw billingError("Sign in to the private sandbox.", 401);
    if (!env.DB) throw billingError("Membership storage is unavailable.", 503);
    const now = Math.floor(Date.now() / 1000);
    const route = url.pathname;
    const platformEmail = sandboxMemberEmail(request);
    const admin = Boolean(identity && isSandboxBillingAdmin(env, platformEmail));
    const operatorRoute = ["/api/membership/admin", "/api/membership/connect", "/api/membership/grant", "/api/membership/community-review", "/api/membership/complimentary"].includes(route);
    const customer = managed && !operatorRoute ? await currentSandboxAccount(request, env) : null;
    if (managed && !operatorRoute && !customer) throw billingError("Sign in to your London Advanced account first.", 401);
    if (operatorRoute && !admin) throw billingError("This action is available to the sandbox administrator.", 403);
    const member = await sandboxMemberId(customer ? "supabase:" + customer.id : identity);
    const email = customer ? customer.email : platformEmail;
    const expiryTest = admin && customer ? readExpiryTest(request, member, now) : null;
    const secretFromEnvironment = Boolean(env.STRIPE_SANDBOX_KEY);
    if (request.method === "POST" && route === "/api/membership/connect") {
      if (!sameSandboxOrigin(request, url)) throw billingError("Invalid membership request origin or format.", 403);
      const data = await request.json().catch(() => ({})) || {};
      return await connectSandboxCredential(env, managed ? "pilot" : member, data.key);
    }
    if (managed) env = await pilotStripeEnvironment(env, admin ? await sandboxMemberId(identity) : null);
    else if (!secretFromEnvironment && env.BILLING_SANDBOX_WRAPPING_KEY) {
      const storedKey = await readSandboxCredential(env, member);
      if (storedKey) env = {...env, STRIPE_SANDBOX_KEY: storedKey};
    }
    if (managed && route === "/api/membership/complimentary") {
      if (request.method === "GET") {
        const {results} = await env.DB.prepare("SELECT email, expires_at FROM billing_complimentary_pass WHERE expires_at > ? ORDER BY expires_at LIMIT 100")
          .bind(now).all();
        return billingJSON({passes:results});
      }
      if (request.method !== "POST" || !sameSandboxOrigin(request, url)) throw billingError("Invalid owner request.", 403);
      const data = await request.json().catch(() => null);
      const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
      if (!accountEmail(email)) throw billingError("Enter a valid email address.", 400);
      if (data.action === "revoke") {
        await env.DB.prepare("DELETE FROM billing_complimentary_pass WHERE email = ?").bind(email).run();
        return billingJSON({ok:true});
      }
      const minutes = data.minutes;
      if (data.action !== "grant" || !Number.isInteger(minutes) || minutes < 1 || minutes > 365 * 1440) {
        throw billingError("Choose a duration between 1 minute and 365 days.", 400);
      }
      const expiresAt = now + minutes * 60;
      await env.DB.prepare(`INSERT INTO billing_complimentary_pass VALUES (?, ?)
        ON CONFLICT(email) DO UPDATE SET expires_at = excluded.expires_at`).bind(email, expiresAt).run();
      return billingJSON({ok:true, expiresAt});
    }
    if (route === "/api/membership/admin" && request.method === "GET") {
      if (!admin) throw billingError("This page is available to the sandbox administrator.", 403);
      const cursor = url.searchParams.get("after") || "";
      if (cursor && !/^[0-9a-f]{64}$/.test(cursor)) throw billingError("Invalid members page.", 400);
      const search = (url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 100);
      return billingJSON({...await readSandboxMembers(env, cursor, now, managed ? member : null, search, managed),
        stripeConfigured: sandboxStripeReady(env)});
    }
    if (request.method === "POST") {
      if (!sameSandboxOrigin(request, url)) {
        throw billingError("Invalid membership request origin or format.", 403);
      }
      const data = await request.json().catch(() => ({})) || {};
      if (route === "/api/membership/expiry-test") {
        if (!admin || !customer) throw billingError("Expiry testing requires the sandbox owner and a signed-in member.", 403);
        if (data.action === "clear") return expiryTestResponse("");
        if (data.action !== "start") throw billingError("Choose an expiry test action.", 400);
        if (expiryTest) throw billingError("End the current expiry test before starting another.", 409);
        const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
        const payments = await Promise.all(rows.map(row => checkoutStatus(env, member, row, now)));
        const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(member).first();
        const membership = effectiveMembership(override, payments, now);
        const index = payments.findIndex(payment => payment.oneTime && payment.active && payment.plan === membership.plan);
        if (membership.source !== "stripe" || index < 0) throw billingError("Sign in with an active, paid sandbox pass to start the test.", 409);
        return expiryTestResponse(`${member}.${rows[index].session_id}.${now + expiryTestDuration}`);
      }
      if (managed && route === "/api/membership/community-review") {
        if (!/^[0-9a-f]{64}$/.test(data.member) || !["approved", "removed"].includes(data.status)) {
          throw billingError("Choose a member and a community action.", 400);
        }
        if (data.status === "approved") {
          const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(data.member).first();
          const rows = (await env.DB.prepare(checkoutRows).bind(data.member).all()).results;
          const payments = await Promise.all(rows.map(row => checkoutStatus(env, data.member, row, now)));
          const profile = await env.DB.prepare("SELECT email FROM billing_member_profile WHERE member_id = ?").bind(data.member).first();
          if (effectiveMembership(override, payments, now, await complimentaryPass(env, profile?.email, now)).tier !== "premium") throw billingError("This member does not have active Premium access.", 409);
        }
        const result = await env.DB.prepare("UPDATE billing_pilot_community SET status = ?, updated_at = ? WHERE member_id = ?")
          .bind(data.status, now, data.member).run();
        if (!result.meta.changes) throw billingError("No community request exists for this member.", 404);
        return billingJSON({ok:true});
      }
      if (managed && route === "/api/membership/community") {
        const url = communityProfile(data.profile);
        if (!url) throw billingError("Enter the HTTPS link to your Facebook profile.", 400);
        const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(member).first();
        const rows = (await env.DB.prepare(checkoutRows).bind(member).all()).results;
        const payments = await Promise.all(rows.map(row => checkoutStatus(env, member, row, now)));
        if (effectiveMembership(override, payments, now, await complimentaryPass(env, email, now)).tier !== "premium") throw billingError("An active pass is required.", 403);
        await env.DB.prepare(`INSERT INTO billing_pilot_community VALUES (?, ?, 'requested', ?)
          ON CONFLICT(member_id) DO UPDATE SET profile_url = excluded.profile_url, status = 'requested', updated_at = excluded.updated_at
          WHERE billing_pilot_community.status <> 'approved'`).bind(member, url, now).run();
        return billingJSON({ok:true});
      }
      if (managed && route === "/api/membership/cancel-checkout") {
        return billingJSON(await withExplorerCheckoutLock(env, member, async started => {
          const rows = (await env.DB.prepare(checkoutRows).bind(member).all()).results;
          for (const row of rows.filter(item => item.session_id)) {
            const current = await checkoutStatus(env, member, row, started);
            if (current.status === "open") await sandboxStripe(env, `checkout/sessions/${row.session_id}/expire`, {});
          }
          return {ok:true};
        }));
      }
      if (route === "/api/membership/checkout") {
        if (customer && await complimentaryPass(env, email, now)) throw billingError("Your complimentary pass is still active.", 409);
        if (expiryTest) throw billingError("End the expiry test before opening Stripe Checkout.", 409);
        return billingJSON({url: await withExplorerCheckoutLock(env, member, started =>
          createMembershipCheckout(env, member, data.plan, url.origin, started, customer?.email, pilotToolReturn(data.from)))});
      }
      if (route === "/api/membership/profile") {
        const name = typeof data.name === "string" ? data.name.trim() : "";
        if (!email) throw billingError("Your sign-in does not supply an email address.", 409);
        if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)) {
          throw billingError("Enter a name between 1 and 100 characters.", 400);
        }
        await env.DB.prepare(`INSERT INTO billing_member_profile VALUES (?, ?, ?, ?)
          ON CONFLICT(member_id) DO UPDATE SET name = excluded.name, email = excluded.email, updated_at = excluded.updated_at`)
          .bind(member, name, email, now).run();
        return billingJSON({name, email});
      }
      if (route === "/api/membership/newsletter") {
        if (typeof data.optedIn !== "boolean") throw billingError("Choose whether to receive the newsletter.", 400);
        await env.DB.prepare(`INSERT INTO billing_newsletter_preference VALUES (?, ?, ?)
          ON CONFLICT(member_id) DO UPDATE SET opted_in = excluded.opted_in, updated_at = excluded.updated_at`)
          .bind(member, Number(data.optedIn), now).run();
        return billingJSON({optedIn: data.optedIn});
      }
      if (route === "/api/membership/grant") {
        const access = data.access;
        const seconds = data.minutes === undefined ? data.days * billingDay : data.minutes * 60;
        if (!["free", "premium", "clear"].includes(access) ||
            (access !== "clear" && (!Number.isSafeInteger(seconds) || seconds % 60 || seconds < 60 || seconds > 365 * billingDay))) {
          throw billingError("Choose Free or Premium and a duration from 1 minute to 365 days.", 400);
        }
        let target = member;
        if (managed) {
          if (typeof data.member !== "string" || !/^[0-9a-f]{64}$/.test(data.member)) throw billingError("Choose a registered member.", 400);
          const profile = await env.DB.prepare("SELECT email FROM billing_member_profile WHERE member_id = ?").bind(data.member).first();
          if (!profile?.email) throw billingError("This member must open their London Advanced membership page first.", 404);
          target = data.member;
        }
        const expiresAt = access === "clear" ? null : now + seconds;
        const write = access === "clear"
          ? env.DB.prepare("DELETE FROM billing_override WHERE member_id = ?").bind(target)
          : env.DB.prepare("INSERT INTO billing_override VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET access = excluded.access, expires_at = excluded.expires_at")
            .bind(target, access, expiresAt);
        await env.DB.batch([write, env.DB.prepare("INSERT INTO billing_override_audit (member_id, action, expires_at, changed_at) VALUES (?, ?, ?, ?)")
          .bind(target, access, expiresAt, now)]);
        return billingJSON({ok: true});
      }
    } else if (request.method === "GET" && route === "/api/membership") {
      const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
      const verifiedReturn = url.searchParams.get("checkout");
      const archived = managed ? (await env.DB.prepare(archivedCheckouts).bind(member).all()).results : [];
      if (verifiedReturn && ![...rows, ...archived].some(row => row.session_id === verifiedReturn)) throw billingError("That checkout does not belong to this membership.", 404);
      const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(member).first();
      const profile = await env.DB.prepare("SELECT name, email FROM billing_member_profile WHERE member_id = ?").bind(member).first();
      if (customer && profile?.email !== customer.email) {
        await env.DB.prepare(`INSERT INTO billing_member_profile VALUES (?, ?, ?, ?)
          ON CONFLICT(member_id) DO UPDATE SET email = excluded.email, updated_at = excluded.updated_at`)
          .bind(member, "", customer.email, now).run();
      }
      const newsletter = await env.DB.prepare("SELECT opted_in, updated_at FROM billing_newsletter_preference WHERE member_id = ?").bind(member).first();
      const configured = sandboxStripeReady(env);
      const states = configured ? await Promise.allSettled(rows.map(row => checkoutStatus(env, member, row, now, expiryTest))) : [];
      const payments = states.filter(state => state.status === "fulfilled").map(state => state.value);
      const complimentary = customer ? await complimentaryPass(env, email, now) : null;
      const membership = effectiveMembership(override, payments, now, complimentary);
      const community = managed ? await env.DB.prepare("SELECT status FROM billing_pilot_community WHERE member_id = ?").bind(member).first() : null;
      const history = configured ? await Promise.allSettled(archived.map(row => checkoutStatus(env, member, row, now))) : [];
      return billingJSON({
        configured, managed, community: community?.status ?? null,
        openCheckout: payments.find(payment => payment.status === "open")?.plan ?? null, canConnect: !managed && !secretFromEnvironment && Boolean(await sandboxWrappingKey(env, "encrypt")),
        membership,
        expiryTest: admin && customer ? {
          canStart: membership.source === "stripe" && payments.some(payment => payment.oneTime && payment.active && payment.plan === membership.plan),
          expiresAt: expiryTest?.expiresAt ?? null,
          remainingSeconds: expiryTest ? Math.max(0, expiryTest.expiresAt - now) : 0,
          elapsed: Boolean(expiryTest && now >= expiryTest.expiresAt)
        } : null,
        purchaseBlocked: Boolean(complimentary) || payments.some(blocksExplorerPurchase),
        profile: {name: profile?.name || "", email},
        admin,
        newsletter: {optedIn: newsletter?.opted_in === 1, updatedAt: newsletter?.updated_at ?? null},
        override: override?.expires_at > now ? {tier: override.access, expiresAt: override.expires_at} : null,
        syncUnavailable: states.some(state => state.status === "rejected"),
        billing: [...payments, ...history.filter(state => state.status === "fulfilled").map(state => state.value)]
          .map(({plan, status, active, expiresAt, paidAt}) => ({plan, status, active, expiresAt, paidAt}))
      });
    }
    return billingJSON({error: "Membership action unavailable."}, 405);
  } catch (error) {
    return billingJSON({error: error.status ? error.message : "The sandbox could not load membership data."}, error.status || 500);
  }
}
