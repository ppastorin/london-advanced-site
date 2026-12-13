import { AuthClient } from "@supabase/auth-js";
import { clearSession, sessionCodec } from "./session.mjs";

const methods = {
  options: "GET", session: "GET", signup: "POST", resend: "POST", verify: "POST", login: "POST",
  recover: "POST", reset: "POST", logout: "POST", profile: "POST", password: "POST", email: "POST",
  "verify-email": "POST", "data-request": "POST",
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const otp = value => typeof value === "string" && /^[0-9]{6,10}$/.test(value);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const safeErrorCodes = {
  terms_required: 409, verification_required: 401, invalid_profile: 400, account_closing: 403,
  account_unavailable: 403, profile_required: 409, invalid_account_request: 400,
};

function json(status, body, cookie) {
  const headers = new Headers(noStore);
  if (cookie) headers.set("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
}
const failure = (code, status = 400, cookie) => json(status, { error: code }, cookie);
const success = (body = {}, cookie) => json(200, { ok: true, ...body }, cookie);

const passwordValid = value => typeof value === "string" && value.length >= 12 && new TextEncoder().encode(value).length <= 72;
const oldPasswordValid = value => typeof value === "string" && value.length > 0 && value.length <= 256;
const email = value => typeof value === "string" && value.length <= 254 && emailPattern.test(value.trim()) ? value.trim().toLowerCase() : "";
const name = value => typeof value === "string" && value.trim() && [...value.trim()].length <= 80 && !/[\p{Cc}\p{Cf}]/u.test(value) ? value.trim() : "";

function providerFailure(error, fallback) {
  if (error?.status === 429) return failure("try_later", 429);
  if (error?.status >= 500 || error?.status === 0) return failure("account_service_unavailable", 503);
  if (error?.code === "captcha_failed") return failure("captcha_required", 400);
  if (error?.code === "weak_password") return failure("weak_password");
  return failure(fallback, fallback === "sign_in_failed" ? 401 : 400);
}

async function readData(request) {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") ?? "")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const decoder = new TextDecoder();
  let body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const fields = JSON.parse(body + decoder.decode());
    return fields && typeof fields === "object" && !Array.isArray(fields) ? fields : null;
  } catch {
    return null;
  }
}

function profileFields(body, termsVersion) {
  const { locale, acceptedTerms } = body;
  const firstName = name(body.firstName);
  const lastName = name(body.lastName);
  if (!firstName || !lastName || !["en", "it"].includes(locale)) return null;
  if (acceptedTerms != null && acceptedTerms !== termsVersion) return null;
  return { given_name: firstName, family_name: lastName, preferred_locale: locale, accepted_version: acceptedTerms ?? null };
}

export async function handleMemberAccount(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (env.LA_MEMBER_ENABLED !== "true" || url.origin !== env.LA_MEMBER_ORIGIN) return failure("not_found", 404);
  const action = url.pathname.slice("/api/account/".length);
  if (!Object.hasOwn(methods, action)) return failure("not_found", 404);
  if (methods[action] !== request.method) return failure("method_not_allowed", 405);
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin) return failure("origin_required", 403);
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.LA_SUPABASE_URL ?? "") ||
    !env.LA_SUPABASE_PUBLISHABLE_KEY || !env.LA_MEMBER_TERMS_VERSION) return failure("account_service_unavailable", 503);
  const signupOpen = env.LA_MEMBER_REGISTRATION === "true";
  const captchaRequired = Boolean(env.LA_MEMBER_TURNSTILE_SITE_KEY);
  const termsVersion = env.LA_MEMBER_TERMS_VERSION;
  if (action === "options") return success({ signupOpen, termsVersion, captchaSiteKey: env.LA_MEMBER_TURNSTILE_SITE_KEY ?? null });
  if (["signup", "resend", "verify"].includes(action) && !signupOpen) return failure("registration_paused", 403);

  try {
    const codec = await sessionCodec(env.LA_MEMBER_SESSION_KEY, url.origin);
    const auth = new AuthClient({
      url: `${env.LA_SUPABASE_URL}/auth/v1`, headers: { apikey: env.LA_SUPABASE_PUBLISHABLE_KEY },
      autoRefreshToken: false, persistSession: false, detectSessionInUrl: false, fetch: fetchImpl,
    });
    const rpc = async (operation, parameters, bearer, admin = false) => {
      const apiKey = admin ? env.LA_SUPABASE_SECRET_KEY : env.LA_SUPABASE_PUBLISHABLE_KEY;
      if (!apiKey) return { error: failure("account_service_unavailable", 503) };
      const headers = { apikey: apiKey, "Content-Type": "application/json" };
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const response = await fetchImpl(`${env.LA_SUPABASE_URL}/rest/v1/rpc/${operation}`, {
        method: "POST", headers, body: JSON.stringify(parameters),
      });
      const data = await response.json();
      if (response.ok) return { data };
      const code = data?.message;
      return { error: Object.hasOwn(safeErrorCodes, code) ? failure(code, safeErrorCodes[code]) : failure("account_service_unavailable", 503) };
    };
    const body = request.method === "POST" ? await readData(request) : {};
    if (body === null) return failure("invalid_request");
    const address = email(body.email);
    const captcha = typeof body.captchaToken === "string" ? body.captchaToken : undefined;
    const authOptions = { captchaToken: captcha };
    if (captchaRequired && ["signup", "login", "recover", "resend", "password", "email", "data-request"].includes(action) && !captcha) {
      return failure("captcha_required");
    }

    if (action === "signup") {
      const profile = profileFields(body, termsVersion);
      if (!address || !profile || !profile.accepted_version || !passwordValid(body.password)) return failure("invalid_registration");
      const { data, error } = await auth.signUp({ email: address, password: body.password, options: { ...authOptions, data: { registration_profile: profile } } });
      if (data?.session) {
        await auth.admin.signOut(data.session.access_token, "local");
        return failure("account_service_unavailable", 503);
      }
      return error && error.code !== "user_already_exists" ? providerFailure(error, "registration_failed") : success();
    }
    if (action === "recover" || action === "resend") {
      if (!address) return failure("invalid_email");
      const result = action === "recover" ? await auth.resetPasswordForEmail(address, authOptions) :
        await auth.resend({ type: "signup", email: address, options: authOptions });
      if (result.error?.status >= 500 || result.error?.code === "captcha_failed") return providerFailure(result.error, "email_unavailable");
      return success();
    }
    if (action === "login" || action === "verify" || action === "reset") {
      if (!address || (action === "login" && !oldPasswordValid(body.password)) || (action !== "login" && !otp(body.code)) ||
        (action === "reset" && !passwordValid(body.password))) return failure("invalid_request");
      const { data, error } = action === "login"
        ? await auth.signInWithPassword({ email: address, password: body.password, options: authOptions })
        : await auth.verifyOtp({ type: action === "reset" ? "recovery" : "email", email: address, token: body.code });
      if (error || !data.session || !data.user?.email_confirmed_at) return providerFailure(error, action === "login" ? "sign_in_failed" : "invalid_code");
      if (action === "reset") {
        const updated = await auth.updateUser({ password: body.password });
        await auth.admin.signOut(data.session.access_token, updated.error ? "local" : "global");
        return updated.error ? providerFailure(updated.error, "password_update_failed") : success({}, clearSession);
      }
      const profile = await rpc("la_member_profile", {}, data.session.access_token);
      if (profile.error) return profile.error;
      if (!profile.data || profile.data.state === "closing") return failure("account_unavailable", 403, clearSession);
      let memberProfile = profile.data;
      const pending = data.user.user_metadata?.registration_profile;
      if (action === "verify" && memberProfile.state === null && pending?.accepted_version === termsVersion) {
        const fields = profileFields({ firstName: pending.given_name, lastName: pending.family_name, locale: pending.preferred_locale, acceptedTerms: pending.accepted_version }, termsVersion);
        if (fields) {
          const saved = await rpc("la_save_member_profile", fields, data.session.access_token);
          if (saved.error) return saved.error;
          memberProfile = saved.data;
        }
      }
      return success({ profile: memberProfile }, await codec.write(data.session));
    }

    let session = await codec.read(request);
    if (!session) return action === "session" ? success({ member: null }) : failure("sign_in_required", 401, clearSession);
    let cookie;
    if (session.expires_at <= Math.floor(Date.now() / 1000) + 15) {
      const refresh = await auth.refreshSession({ refresh_token: session.refresh_token });
      if (refresh.error?.status >= 500) return providerFailure(refresh.error, "sign_in_failed");
      if (!refresh.data.session) return failure("sign_in_required", 401, clearSession);
      cookie = await codec.write(refresh.data.session, session.until);
      session = { ...refresh.data.session, until: session.until };
    }
    const { access_token: token } = session;
    if (action === "logout") {
      const { error } = await auth.admin.signOut(token, body.allSessions === true ? "global" : "local");
      return error && error.status !== 401 && error.status !== 403 ? providerFailure(error, "sign_out_failed") : success({}, clearSession);
    }
    const user = await auth.getUser(token);
    if (user.error?.status >= 500) return providerFailure(user.error, "sign_in_failed");
    if (!user.data.user?.email_confirmed_at) return failure("sign_in_required", 401, clearSession);
    const profile = await rpc("la_member_profile", {}, token);
    if (profile.error) return profile.error;
    if (!profile.data || profile.data.state === "closing") return failure("account_unavailable", 403, clearSession);
    if (action === "session") return success({ member: { email: user.data.user.email, profile: profile.data } }, cookie);
    if (action === "profile") {
      const validated = profileFields(body, termsVersion);
      if (!validated) return failure("invalid_profile");
      const saved = await rpc("la_save_member_profile", validated, token);
      return saved.error ?? success({ profile: saved.data }, cookie);
    }
    if (action === "verify-email") {
      if (!address || !otp(body.code) || ![user.data.user.email, user.data.user.new_email].includes(address)) {
        return failure("invalid_code");
      }
      const { data, error } = await auth.verifyOtp({ type: "email_change", email: address, token: body.code });
      if (error) return providerFailure(error, "invalid_code");
      if (data?.session && data.user?.id === user.data.user.id) {
        await auth.admin.signOut(data.session.access_token, "global");
        return success({ signedOut: true }, clearSession);
      }
      return success({ signedOut: false }, cookie);
    }
    if (!oldPasswordValid(body.currentPassword)) return failure("current_password_required");
    if (action === "password" && !passwordValid(body.password)) return failure("weak_password");
    if (action === "email" && !address) return failure("invalid_email");
    if (action === "data-request" && (!uuid.test(body.operation ?? "") || !["export", "closure"].includes(body.kind) ||
        (body.kind === "closure" && body.confirmed !== true))) return failure("invalid_account_request");
    const recent = await auth.signInWithPassword({ email: user.data.user.email, password: body.currentPassword, options: authOptions });
    if (recent.error || !recent.data.session || recent.data.user?.id !== user.data.user.id) return providerFailure(recent.error, "sign_in_failed");
    const freshToken = recent.data.session.access_token;
    if (action === "data-request") {
      const queued = await rpc("la_request_member_data", { subject: user.data.user.id, operation: body.operation, request_kind: body.kind }, null, true);
      await auth.admin.signOut(freshToken, !queued.error && body.kind === "closure" ? "global" : "local");
      if (queued.error) return queued.error;
      return success({ requestId: queued.data }, body.kind === "closure" ? clearSession : cookie);
    }
    const update = await auth.updateUser(action === "password" ? { password: body.password } : { email: address });
    await auth.admin.signOut(freshToken, !update.error && action === "password" ? "global" : "local");
    if (update.error) return providerFailure(update.error, action === "password" ? "password_update_failed" : "email_update_failed");
    return success({ signedOut: action === "password" }, action === "password" ? clearSession : cookie);
  } catch {
    return failure("account_service_unavailable", 503);
  }
}
