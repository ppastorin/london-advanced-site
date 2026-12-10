const accountCookie = "__Host-la_sandbox_account";
const accountToken = token => typeof token === "string" && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) && token.length < 3800;
const accountEmail = email => typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const accountPassword = value => typeof value === "string" && value.length >= 12 && value.length <= 128;
const accountOtp = value => typeof value === "string" && /^\d{6,8}$/.test(value);

function sandboxAccountsReady(env) {
  return /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env.AUTH_SANDBOX_URL || "") &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.AUTH_SANDBOX_PUBLISHABLE_KEY || "");
}

function accountSessionToken(request) {
  const token = request.headers.get("Cookie")?.split(/;\s*/).find(item => item.startsWith(accountCookie + "="))?.slice(accountCookie.length + 1);
  return accountToken(token) ? token : null;
}

function accountJSON(payload, token, maxAge = 0) {
  const headers = {"Cache-Control":"private, no-store"};
  if (token !== undefined) headers["Set-Cookie"] =
    `${accountCookie}=${token}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
  return Response.json(payload, {headers});
}

async function accountProvider(env, resource, options = {}) {
  const headers = {apikey: env.AUTH_SANDBOX_PUBLISHABLE_KEY};
  if (options.token) headers.Authorization = "Bearer " + options.token;
  if (options.data) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const result = await fetch(new URL("/auth/v1/" + resource, env.AUTH_SANDBOX_URL).href, {
      method: options.method || (options.data ? "POST" : "GET"), headers,
      body: options.data ? JSON.stringify(options.data) : undefined, redirect:"manual", signal:controller.signal
    });
    if (result.ok) return result.status === 204 ? {} : await result.json();
    if (result.status === 429) throw billingError("Too many account requests. Wait before trying again.", 429);
    if (result.status >= 400 && result.status < 500) {
      const status = result.status === 401 ? 401 : 400;
      throw billingError("The account request was rejected. Check your email, password or verification code.", status);
    }
  } catch (error) {
    if (error.status) throw error;
  } finally {
    clearTimeout(timer);
  }
  throw billingError("Sandbox account verification is temporarily unavailable.", 503);
}

function verifiedSandboxAccount(user) {
  return user?.id && accountEmail(user.email) && user.email_confirmed_at ? user : null;
}

async function currentSandboxAccount(request, env) {
  const token = accountSessionToken(request);
  if (!token) return null;
  try { return verifiedSandboxAccount(await accountProvider(env, "user", {token})); }
  catch (error) { if (error.status === 401 || error.status === 400) return null; throw error; }
}

function accountSignedIn(result) {
  const user = verifiedSandboxAccount(result.user);
  if (!user || !accountToken(result.access_token)) throw billingError("Confirm your email before signing in.", 403);
  const lifetime = Number(result.expires_in);
  if (!Number.isFinite(lifetime) || lifetime < 1) throw billingError("Invalid Sandbox sign-in response.", 502);
  return accountJSON({email:user.email}, result.access_token, Math.floor(Math.min(3600, lifetime)));
}

async function handleSandboxAccount(request, env, url) {
  const action = url.pathname.slice("/api/account/".length);
  try {
    const configured = sandboxAccountsReady(env);
    if (action === "status" && request.method === "GET") {
      const user = configured ? await currentSandboxAccount(request, env) : null;
      return accountJSON({configured, email:user?.email || null});
    }
    if (request.method !== "POST" || !sameSandboxOrigin(request, url)) throw billingError("Invalid account request.", 403);
    if (!configured) throw billingError("The identity test project is not connected yet.", 503);
    const raw = await request.text();
    if (raw.length > 2048) throw billingError("The account request is too large.", 400);
    let data;
    try { data = JSON.parse(raw) || {}; } catch { throw billingError("Invalid account request.", 400); }
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    const token = accountSessionToken(request);

    if (action === "signout") {
      if (token) await accountProvider(env, "logout?scope=local", {token, method:"POST"}).catch(() => {});
      return accountJSON({ok:true}, "");
    }
    if (action === "password") {
      const user = await currentSandboxAccount(request, env);
      if (!user) throw billingError("Sign in before changing your password.", 401);
      if (!accountPassword(data.password) || typeof data.currentPassword !== "string" || data.currentPassword.length > 128) {
        throw billingError("Enter your current password and a new password of at least 12 characters.", 400);
      }
      const verified = await accountProvider(env, "token?grant_type=password", {
        data:{email:user.email, password:data.currentPassword}
      });
      if (verified.user?.id !== user.id || !accountToken(verified.access_token)) throw billingError("Current password verification failed.", 403);
      await accountProvider(env, "user", {method:"PUT", token:verified.access_token, data:{password:data.password}});
      await accountProvider(env, "logout?scope=global", {token:verified.access_token, method:"POST"}).catch(() => {});
      return accountJSON({ok:true}, "");
    }
    if (!accountEmail(email)) throw billingError("Enter a valid email address.", 400);
    if (["signup","signin","reset"].includes(action) && !accountPassword(data.password)) {
      throw billingError("Use a password between 12 and 128 characters.", 400);
    }
    if (action === "signup") {
      await accountProvider(env, "signup", {data:{email,password:data.password}});
      return accountJSON({message:"Check your email for the verification code."});
    }
    if (action === "signin") return accountSignedIn(await accountProvider(env, "token?grant_type=password", {data:{email,password:data.password}}));
    if (action === "forgot") {
      await accountProvider(env, "recover", {data:{email}}).catch(error => {
        if (error.status !== 400 && error.status !== 401) throw error;
      });
      return accountJSON({message:"If an account exists, a reset code will be sent to that address."});
    }
    if (action === "verify" || action === "reset") {
      if (!accountOtp(data.code)) throw billingError("Enter the code from your email.", 400);
      const result = await accountProvider(env, "verify", {data:{email, token:data.code, type:action === "verify" ? "signup" : "recovery"}});
      if (action === "verify") return accountSignedIn(result);
      if (!verifiedSandboxAccount(result.user) || !accountToken(result.access_token)) throw billingError("Password reset could not be verified.", 403);
      await accountProvider(env, "user", {method:"PUT", token:result.access_token, data:{password:data.password}});
      await accountProvider(env, "logout?scope=global", {token:result.access_token, method:"POST"}).catch(() => {});
      return accountJSON({ok:true}, "");
    }
    throw billingError("Account action unavailable.", 404);
  } catch (error) {
    return billingJSON({error:error.status ? error.message : "The account request could not be completed."}, error.status || 500);
  }
}
