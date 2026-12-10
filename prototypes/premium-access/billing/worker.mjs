const membershipPlans = {
  pass: {price: "STRIPE_SANDBOX_PASS_PRICE", amount: 999, mode: "payment", name: "Explorer Pass"},
  annual: {price: "STRIPE_SANDBOX_ANNUAL_PRICE", amount: 3999, mode: "subscription", name: "Explorer Annual"}
};
const billingDay = 86400;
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

async function connectSandboxCredential(env, member, candidate) {
  const key = await sandboxWrappingKey(env, "encrypt");
  if (!key || env.STRIPE_SANDBOX_KEY) throw billingError("Sandbox key setup is unavailable here.", 409);
  if (typeof candidate !== "string" || !/^rk_test_[a-zA-Z0-9]{20,240}$/.test(candidate)) {
    throw billingError("Enter a restricted Stripe Sandbox key beginning with rk_test_.", 400);
  }
  // Verify the key against the exact configured catalogue before storing it.
  await Promise.all(Object.entries(membershipPlans).map(([name, plan]) =>
    verifiedSandboxPrice({...env, STRIPE_SANDBOX_KEY: candidate}, name, plan)));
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

function subscriptionAccess(subscription, price, now) {
  const item = subscription?.items?.data?.find(entry => entry.price?.id === price);
  const expiresAt = Number(item?.current_period_end) || 0;
  const invoice = subscription?.latest_invoice;
  return {
    status: subscription?.status || "unknown",
    active: subscription?.livemode === false && subscription.status === "active" && invoice?.status === "paid" && expiresAt > now,
    expiresAt,
    endsAtPeriodEnd: Boolean(subscription?.cancel_at_period_end || subscription?.cancel_at)
  };
}

async function checkoutStatus(env, member, row, now) {
  if (!row.session_id) return {plan: row.plan, status: "initiated", active: false};
  const plan = membershipPlans[row.plan];
  const query = new URLSearchParams({"expand[0]": row.plan === "pass" ? "payment_intent.latest_charge" : "subscription.latest_invoice"});
  const session = await sandboxStripe(env, `checkout/sessions/${row.session_id}?${query}`);
  if (session.livemode !== false || session.client_reference_id !== member ||
      session.metadata?.plan !== row.plan || session.metadata?.price !== env[plan.price] || session.mode !== plan.mode) {
    throw billingError("Checkout did not match this sandbox membership.", 502);
  }
  const info = {
    plan: row.plan, status: session.status, active: false, customer: session.customer, url: session.url,
    customerName: session.customer_details?.individual_name || session.customer_details?.name || null,
    customerEmail: session.customer_details?.email || null,
    amount: session.amount_total, currency: session.currency, paymentStatus: session.payment_status,
    startedAt: row.started_at
  };
  if (session.status !== "complete" || session.payment_status !== "paid") return info;
  if (row.plan === "annual") return {...info, ...subscriptionAccess(session.subscription, env[plan.price], now)};
  const charge = session.payment_intent?.latest_charge;
  const expiresAt = charge?.created ? charge.created + 30 * billingDay : 0;
  const verified = charge?.livemode === false && charge.paid === true && charge.captured === true &&
    charge.amount === plan.amount && charge.currency === "gbp" && !charge.refunded && !charge.disputed;
  return {...info, status: verified ? (expiresAt > now ? "paid" : "expired") : "inactive",
    active: verified && expiresAt > now, expiresAt, paidAt: charge?.created || null};
}

function effectiveMembership(override, payments, now) {
  if (override?.expires_at > now) {
    return {tier: override.access, source: "grant", expiresAt: override.expires_at};
  }
  const active = payments.filter(payment => payment.active).sort((a, b) => b.expiresAt - a.expiresAt)[0];
  if (!active) return {tier: "free", source: "default"};
  return {tier: "premium", source: "stripe", plan: active.plan, expiresAt: active.expiresAt};
}

async function verifiedSandboxPrice(env, planName, plan) {
  const price = await sandboxStripe(env, `prices/${env[plan.price]}`);
  if (price.livemode !== false || !price.active || price.currency !== "gbp" ||
      price.unit_amount !== plan.amount || price.type !== (planName === "annual" ? "recurring" : "one_time") ||
      (planName === "annual" && (price.recurring?.interval !== "year" || price.recurring?.interval_count !== 1))) {
    throw billingError("This Stripe Sandbox price does not match the Explorer plan.", 409);
  }
  return price;
}

function blocksExplorerPurchase(payment) {
  return payment.active || payment.status === "complete" ||
    (payment.plan === "annual" && ["trialing", "active", "past_due", "unpaid", "incomplete", "paused"].includes(payment.status));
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

async function createMembershipCheckout(env, member, planName, origin, now, email) {
  const plan = membershipPlans[planName];
  if (typeof planName !== "string" || !Object.hasOwn(membershipPlans, planName)) throw billingError("Choose an Explorer plan.", 400);
  const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
  const existing = await Promise.all(rows.filter(row => row.session_id).map(row => checkoutStatus(env, member, row, now)));
  const blocked = existing.find(blocksExplorerPurchase);
  if (blocked) {
    const name = membershipPlans[blocked.plan].name;
    const note = blocked.status === "complete" ? "A payment is still pending." :
      blocked.plan === "annual" ? "Manage it in the billing portal and wait until it ends before buying another plan." :
      "You can buy another plan once the pass expires.";
    throw billingError(`You already have Explorer access or billing in progress with ${name}. ${note}`, 409);
  }
  const open = existing.find(payment => payment.status === "open");
  if (open && open.plan === planName && open.url) return stripeURL(open.url, "checkout.stripe.com");
  if (open) throw billingError(`Checkout for ${membershipPlans[open.plan].name} is already open. Finish it or wait for it to expire before choosing another plan.`, 409);
  const pending = rows.find(row => !row.session_id && row.plan !== planName && now - row.started_at < 3600);
  if (pending) throw billingError(`Checkout for ${membershipPlans[pending.plan].name} may still be starting. Reopen that checkout to check before choosing another plan.`, 409);

  const price = await verifiedSandboxPrice(env, planName, plan);
  const proposed = crypto.randomUUID();
  const query = "SELECT * FROM billing_checkout WHERE member_id = ? AND plan = ?";
  await env.DB.prepare("INSERT OR IGNORE INTO billing_checkout (member_id, plan, attempt_id, started_at) VALUES (?, ?, ?, ?)")
    .bind(member, planName, proposed, now).run();
  let row = await env.DB.prepare(query).bind(member, planName).first();
  // Reuse the same Stripe idempotency key for concurrent clicks and interrupted requests.
  if (row.session_id || now - row.started_at >= 3600) {
    await env.DB.prepare("UPDATE billing_checkout SET attempt_id = ?, started_at = ?, session_id = NULL WHERE member_id = ? AND plan = ? AND attempt_id = ?")
      .bind(proposed, now, member, planName, row.attempt_id).run();
    row = await env.DB.prepare(query).bind(member, planName).first();
  }
  const session = await sandboxStripe(env, "checkout/sessions", {
    mode: plan.mode, integration_identifier: "london-advanced-sandbox-krwmxpga",
    "adaptive_pricing[enabled]": "false", "automatic_tax[enabled]": "false", "managed_payments[enabled]": "false",
    "line_items[0][price]": price.id, "line_items[0][quantity]": "1",
    ...(email ? {customer_email: email} : {}),
    client_reference_id: member, "metadata[plan]": planName, "metadata[price]": price.id,
    success_url: `${origin}/membership/?checkout={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/membership/?cancelled=1`
  }, `la-sandbox-${row.attempt_id}`);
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

async function readSandboxMembers(env, cursor, now) {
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
    WHERE members.member_id > ? ORDER BY members.member_id LIMIT 11`)
    .bind(cursor).all()).results;
  const visible = rows.slice(0, 10);
  const members = await Promise.all(visible.map(async row => {
    const checkouts = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(row.member_id).all()).results;
    const payments = await Promise.all(checkouts.map(async checkout => {
      const fallback = {plan: checkout.plan, status: checkout.session_id ? "status unavailable" : "initiated",
        active: false, startedAt: checkout.started_at};
      if (!sandboxStripeReady(env)) return fallback;
      try { return await checkoutStatus(env, row.member_id, checkout, now); } catch { return fallback; }
    }));
    const customer = payments.find(payment => payment.customerEmail || payment.customerName);
    const unavailable = Boolean(payments.some(payment => payment.status === "status unavailable"));
    const membership = effectiveMembership(row, payments, now);
    if (unavailable && membership.source === "default") {
      membership.tier = "unknown";
    }
    return {
      id: row.member_id, name: row.name || customer?.customerName || null,
      email: row.email || customer?.customerEmail || null,
      membership,
      newsletter: {optedIn: row.opted_in === 1, updatedAt: row.consent_at},
      billing: payments.map(({plan, status, amount, currency, paymentStatus, startedAt, paidAt, expiresAt, endsAtPeriodEnd}) => ({
        plan, status, amount, currency, paymentStatus, startedAt, paidAt, expiresAt, endsAtPeriodEnd
      }))
    };
  }));
  return {members, next: rows.length > visible.length ? visible.at(-1).member_id : null};
}

async function sandboxMemberId(identity) {
  const hashed = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity)));
  return Array.from(hashed, value => value.toString(16).padStart(2, "0")).join("");
}

async function handleMembership(request, env, url) {
  try {
    // The hosted owner-private sandbox supplies this identity. Demo grants only affect that identity.
    const identity = request.headers.get("oai-authenticated-user-id");
    if (!identity) throw billingError("Sign in to the private sandbox.", 401);
    if (!env.DB) throw billingError("Membership storage is unavailable.", 503);
    const now = Math.floor(Date.now() / 1000);
    const route = url.pathname;
    const platformEmail = sandboxMemberEmail(request);
    const admin = isSandboxBillingAdmin(env, platformEmail);
    const managed = typeof sandboxAccountsReady === "function" && sandboxAccountsReady(env);
    const operatorRoute = ["/api/membership/admin", "/api/membership/connect", "/api/membership/grant"].includes(route);
    const customer = managed && !operatorRoute ? await currentSandboxAccount(request, env) : null;
    if (managed && !operatorRoute && !customer) throw billingError("Sign in to your London Advanced account first.", 401);
    if (managed && operatorRoute && !admin) throw billingError("This action is available to the sandbox administrator.", 403);
    const member = await sandboxMemberId(customer ? "supabase:" + customer.id : identity);
    const email = customer ? customer.email : platformEmail;
    const secretFromEnvironment = Boolean(env.STRIPE_SANDBOX_KEY);
    if (request.method === "POST" && route === "/api/membership/connect") {
      if (!sameSandboxOrigin(request, url)) throw billingError("Invalid membership request origin or format.", 403);
      const data = await request.json().catch(() => ({})) || {};
      return await connectSandboxCredential(env, member, data.key);
    }
    if (!secretFromEnvironment && env.BILLING_SANDBOX_WRAPPING_KEY && (!customer || admin)) {
      // Only the owner-private preview can reuse the owner's test credential for a test account.
      const storedKey = await readSandboxCredential(env, customer ? await sandboxMemberId(identity) : member);
      if (storedKey) env = {...env, STRIPE_SANDBOX_KEY: storedKey};
    }
    if (route === "/api/membership/admin" && request.method === "GET") {
      if (!admin) throw billingError("This page is available to the sandbox administrator.", 403);
      const cursor = url.searchParams.get("after") || "";
      if (cursor && !/^[0-9a-f]{64}$/.test(cursor)) throw billingError("Invalid members page.", 400);
      return billingJSON(await readSandboxMembers(env, cursor, now));
    }
    if (request.method === "POST") {
      if (!sameSandboxOrigin(request, url)) {
        throw billingError("Invalid membership request origin or format.", 403);
      }
      const data = await request.json().catch(() => ({})) || {};
      if (route === "/api/membership/checkout") {
        return billingJSON({url: await withExplorerCheckoutLock(env, member, started =>
          createMembershipCheckout(env, member, data.plan, url.origin, started, customer?.email))});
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
        const days = data.days;
        if (!["free", "premium", "clear"].includes(access) ||
            (access !== "clear" && (!Number.isInteger(days) || days < 1 || days > 365))) {
          throw billingError("Choose Free or Premium and a duration between 1 and 365 days.", 400);
        }
        const expiresAt = access === "clear" ? null : now + days * billingDay;
        const write = access === "clear"
          ? env.DB.prepare("DELETE FROM billing_override WHERE member_id = ?").bind(member)
          : env.DB.prepare("INSERT INTO billing_override VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET access = excluded.access, expires_at = excluded.expires_at")
            .bind(member, access, expiresAt);
        await env.DB.batch([write, env.DB.prepare("INSERT INTO billing_override_audit (member_id, action, expires_at, changed_at) VALUES (?, ?, ?, ?)")
          .bind(member, access, expiresAt, now)]);
        return billingJSON({ok: true});
      }
      if (route === "/api/membership/portal") {
        const annual = await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ? AND plan = 'annual'").bind(member).first();
        const status = annual ? await checkoutStatus(env, member, annual, now) : null;
        if (!billingId("cus", status?.customer) || status.status === "open") throw billingError("Complete an annual Sandbox checkout first.", 409);
        const config = env.STRIPE_SANDBOX_PORTAL_CONFIG;
        if (!billingId("bpc", config)) throw billingError("Stripe Sandbox Customer Portal is awaiting configuration.", 503);
        const response = await sandboxStripe(env, "billing_portal/sessions", {
          customer: status.customer, configuration: config, return_url: `${url.origin}/membership/`
        });
        if (response.livemode !== false) throw billingError("This was not a Stripe Sandbox portal session.", 502);
        return billingJSON({url: stripeURL(response.url, "billing.stripe.com")});
      }
    } else if (request.method === "GET" && route === "/api/membership") {
      const rows = (await env.DB.prepare("SELECT * FROM billing_checkout WHERE member_id = ?").bind(member).all()).results;
      const verifiedReturn = url.searchParams.get("checkout");
      if (verifiedReturn && !rows.some(row => row.session_id === verifiedReturn)) throw billingError("That checkout does not belong to this membership.", 404);
      const override = await env.DB.prepare("SELECT * FROM billing_override WHERE member_id = ?").bind(member).first();
      const profile = await env.DB.prepare("SELECT name FROM billing_member_profile WHERE member_id = ?").bind(member).first();
      const newsletter = await env.DB.prepare("SELECT opted_in, updated_at FROM billing_newsletter_preference WHERE member_id = ?").bind(member).first();
      const configured = sandboxStripeReady(env);
      const states = configured ? await Promise.allSettled(rows.map(row => checkoutStatus(env, member, row, now))) : [];
      const payments = states.filter(state => state.status === "fulfilled").map(state => state.value);
      return billingJSON({
        configured, managed, canConnect: !managed && !secretFromEnvironment && Boolean(await sandboxWrappingKey(env, "encrypt")), portalConfigured: billingId("bpc", env.STRIPE_SANDBOX_PORTAL_CONFIG),
        membership: effectiveMembership(override, payments, now),
        purchaseBlocked: payments.some(blocksExplorerPurchase),
        profile: {name: profile?.name || "", email},
        admin,
        newsletter: {optedIn: newsletter?.opted_in === 1, updatedAt: newsletter?.updated_at ?? null},
        override: override?.expires_at > now ? {tier: override.access, expiresAt: override.expires_at} : null,
        syncUnavailable: states.some(state => state.status === "rejected"),
        billing: payments.map(({plan, status, active, expiresAt, endsAtPeriodEnd}) => ({plan, status, active, expiresAt, endsAtPeriodEnd}))
      });
    }
    return billingJSON({error: "Membership action unavailable."}, 405);
  } catch (error) {
    return billingJSON({error: error.status ? error.message : "The sandbox could not load membership data."}, error.status || 500);
  }
}
