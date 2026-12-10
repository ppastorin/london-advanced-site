const accountCookie = "__Host-la_sandbox_account";
const accountLinkCookie = "__Host-la_sandbox_email_link";
const accountRecoveryCookie = "__Host-la_sandbox_recovery";
const accountToken = token => typeof token === "string" && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) && token.length < 3800;
const accountEmail = email => typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const accountPassword = value => typeof value === "string" && value.length >= 12 && value.length <= 128;

const accountProviderMessages = {
  invalid_credentials: "That email and password didn’t match. Use the email you registered with and your most recently saved password.",
  email_not_confirmed: "Confirm your email before signing in.",
  same_password: "Choose a password different from your current password.",
  weak_password: "Choose a stronger password. A longer passphrase with mixed characters is a good option.",
  otp_expired: "This email link has expired. Request a new link.",
  flow_state_expired: "This email link has expired. Request a new link.",
  session_expired: "This reset session has expired. Request a new password reset link.",
  session_not_found: "This session has ended. Sign in again or request a new password reset link.",
  over_email_send_rate_limit: "The sandbox email limit was reached. Use the latest link already in your inbox. If you need a new one, wait up to an hour.",
  over_request_rate_limit: "Too many account requests. Try again in a few minutes."
};
function sandboxAccountsReady(env) {
  return /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env.AUTH_SANDBOX_URL || "") &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(env.AUTH_SANDBOX_PUBLISHABLE_KEY || "");
}

function accountCookieValue(request, name) {
  return request.headers.get("Cookie")?.split(/;\s*/).find(item => item.startsWith(name + "="))?.slice(name.length + 1);
}

function accountSessionToken(request, name = accountCookie) {
  const token = accountCookieValue(request, name);
  return accountToken(token) ? token : null;
}

function accountJSON(payload, cookies = []) {
  const headers = new Headers({"Cache-Control":"private, no-store"});
  for (const [name, value = "", maxAge = 0] of cookies) {
    headers.append("Set-Cookie", `${name}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`);
  }
  return Response.json(payload, {headers});
}

function base64url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function accountEmailLink(env, url, action, data) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const redirect = new URLSearchParams({redirect_to: url.origin + "/account/"});
  const resource = action === "signup" ? "signup" : "recover";
  const result = await accountProvider(env, resource + "?" + redirect, {
    data:{...data, code_challenge:challenge, code_challenge_method:"s256"}
  });
  if (result.access_token) throw billingError("Turn on Confirm email in the sandbox identity project before creating accounts.", 503);
  const message = action === "signup"
    ? "Check your email and open the verification link in this browser."
    : "If an account exists, open the reset link from your email in this browser.";
  return accountJSON({message}, [[accountLinkCookie, action + "." + verifier, 3600]]);
}

async function accountProvider(env, resource, options = {}) {
  const headers = {apikey: env.AUTH_SANDBOX_PUBLISHABLE_KEY};
  if (options.token) headers.Authorization = "Bearer " + options.token;
  if (options.data) headers["Content-Type"] = "application/json";
  const endpoint = resource.split("?")[0];
  const sendsEmail = ["signup", "recover"].includes(endpoint);
  const controller = new AbortController();
  // Allow time for Supabase to report its own 10-second SMTP deadline.
  const timer = setTimeout(() => controller.abort(), sendsEmail ? 15000 : 10000);
  try {
    const result = await fetch(new URL("/auth/v1/" + resource, env.AUTH_SANDBOX_URL).href, {
      method: options.method || (options.data ? "POST" : "GET"), headers,
      body: options.data ? JSON.stringify(options.data) : undefined, redirect:"manual", signal:controller.signal
    });
    if (result.ok) return result.status === 204 ? {} : await result.json();
    if (result.status >= 400 && result.status < 500) {
      const data = await result.json().catch(() => null);
      const code = data?.error_code || data?.code;
      const recognised = Object.hasOwn(accountProviderMessages, code);
      console.warn("Sandbox auth rejected", endpoint, result.status, recognised ? code : "unclassified");
      const message = recognised ? accountProviderMessages[code] : result.status === 429
        ? (sendsEmail
          ? "A new email couldn’t be sent yet. Check for the latest link in your inbox and wait before requesting another."
          : accountProviderMessages.over_request_rate_limit)
        : "The account request was rejected. Check your email, password or link and try again.";
      throw billingError(message, [401, 429].includes(result.status) ? result.status : 400);
    }
    console.warn("Sandbox auth upstream error", endpoint, result.status);
    if (sendsEmail && result.status >= 500) {
      const message = result.status === 504
        ? "Supabase timed out while sending the email. Check the SMTP connection in Supabase Auth logs."
        : "Supabase couldn’t send the email. Check the latest error in Supabase Auth logs.";
      throw billingError(message, 503);
    }
  } catch (error) {
    if (error.status) throw error;
    const timedOut = controller.signal.aborted || error.name === "AbortError";
    console.warn("Sandbox auth request failed", endpoint, timedOut ? "timeout" : "network");
    if (sendsEmail) {
      throw billingError("The email request couldn’t be confirmed. Check your test inbox and Supabase Auth logs before retrying.", 503);
    }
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

function accountSignedIn(result, extraCookies = [], payload = {}) {
  const user = verifiedSandboxAccount(result.user);
  if (!user || !accountToken(result.access_token)) throw billingError("Confirm your email before signing in.", 403);
  const lifetime = Number(result.expires_in);
  if (!Number.isFinite(lifetime) || lifetime < 1) throw billingError("Invalid Sandbox sign-in response.", 502);
  return accountJSON({email:user.email, ...payload}, [[accountCookie, result.access_token, Math.floor(Math.min(3600, lifetime))], ...extraCookies]);
}

async function handleSandboxAccount(request, env, url) {
  const action = url.pathname.slice("/api/account/".length);
  try {
    const configured = sandboxAccountsReady(env);
    if (action === "status" && request.method === "GET") {
      const user = configured ? await currentSandboxAccount(request, env) : null;
      return accountJSON({configured, email:user?.email || null, recovery: Boolean(configured && accountSessionToken(request, accountRecoveryCookie))});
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
      return accountJSON({ok:true}, [[accountCookie], [accountRecoveryCookie], [accountLinkCookie]]);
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
      return accountJSON({ok:true}, [[accountCookie], [accountRecoveryCookie], [accountLinkCookie]]);
    }
    if (action === "email-link") {
      const flow = /^(signup|forgot)\.([A-Za-z0-9_-]{43})$/.exec(accountCookieValue(request, accountLinkCookie) || "");
      if (!flow || typeof data.code !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(data.code)) {
        throw billingError("Open the latest email link in the browser where you started. If it expired, request another link.", 400);
      }
      const result = await accountProvider(env, "token?grant_type=pkce", {
        data:{auth_code:data.code, code_verifier:flow[2]}
      });
      if (flow[1] === "signup") return accountSignedIn(result, [[accountLinkCookie], [accountRecoveryCookie]]);
      const lifetime = Number(result.expires_in);
      if (!verifiedSandboxAccount(result.user) || !accountToken(result.access_token) || !Number.isFinite(lifetime) || lifetime < 1) {
        throw billingError("Password reset could not be verified.", 403);
      }
      return accountJSON({recovery:true, recoveryEmail:result.user.email}, [[accountCookie], [accountLinkCookie], [accountRecoveryCookie, result.access_token, Math.floor(Math.min(600, lifetime))]]);
    }
    if (action === "reset") {
      const recovery = accountSessionToken(request, accountRecoveryCookie);
      if (!recovery) throw billingError("Open a password reset link before choosing a new password.", 403);
      if (!accountPassword(data.password)) throw billingError("Use a password between 12 and 128 characters.", 400);
      if (data.password !== data.confirmPassword) throw billingError("The two passwords don’t match.", 400);
      const updated = await accountProvider(env, "user", {method:"PUT", token:recovery, data:{password:data.password}});
      await accountProvider(env, "logout?scope=global", {token:recovery, method:"POST"}).catch(() => {});
      const user = verifiedSandboxAccount(updated.user || updated);
      if (user) {
        try {
          const fresh = await accountProvider(env, "token?grant_type=password", {
            data:{email:user.email, password:data.password}
          });
          if (fresh.user?.id === user.id) return accountSignedIn(fresh, [[accountRecoveryCookie], [accountLinkCookie]], {passwordReset:true});
        } catch {
          // The password update succeeded. Offer a manual sign-in if a new session could not be issued.
        }
      }
      return accountJSON({
        ok:true, email:user?.email || null,
        message:"Password saved. Sign in with your new password. If sign-in is rate-limited, wait a few minutes and try again."
      }, [[accountCookie], [accountRecoveryCookie], [accountLinkCookie]]);
    }
    if (!accountEmail(email)) throw billingError("Enter a valid email address.", 400);
    if (action === "signup" && !accountPassword(data.password)) {
      throw billingError("Use a password between 12 and 128 characters.", 400);
    }
    if (action === "signup") return await accountEmailLink(env, url, action, {email,password:data.password});
    if (action === "signin") {
      if (typeof data.password !== "string" || !data.password || data.password.length > 128) {
        throw billingError("Enter your password.", 400);
      }
      return accountSignedIn(await accountProvider(env, "token?grant_type=password", {data:{email,password:data.password}}));
    }
    if (action === "forgot") {
      try { return await accountEmailLink(env, url, action, {email}); }
      catch (error) {
        if (error.status !== 400 && error.status !== 401) throw error;
        return accountJSON({message:"If an account exists, open the latest reset link from your email in this browser."});
      }
    }
    throw billingError("Account action unavailable.", 404);
  } catch (error) {
    return billingJSON({error:error.status ? error.message : "The account request could not be completed."}, error.status || 500);
  }
}
