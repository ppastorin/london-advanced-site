const origins = {
  places: "https://london-by-mood.ppastorin.workers.dev",
  site: "https://www.londonadvanced.com"
};
const lookups = new Map([
  ["/api/geocode", ["GET", "places"]],
  ["/api/route", ["POST", "places"]],
  ["/api/bikepoints", ["GET", "places"]],
  ["/api/bookshop-geocode", ["GET", "site"]],
  ["/api/charity-geocode", ["GET", "site"]],
  ["/api/loo-geocode", ["GET", "site"]]
]);

function responseHeaders(type) {
  return {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff"
  };
}

async function lookup(request, url, [method, origin]) {
  const headers = responseHeaders("application/json; charset=utf-8");
  if (method !== request.method) return new Response(null, {status: 405, headers: {...headers, Allow: method}});
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") return new Response(null, {status: 403, headers});
  const endpoint = new URL(url.pathname, origins[origin]);
  endpoint.search = url.search;
  const upstreamHeaders = {Accept: "application/json"};
  let body;
  if (method === "POST") {
    body = await request.text();
    if (body.length > 16384) return new Response(null, {status: 413, headers});
    upstreamHeaders["Content-Type"] = "application/json";
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const upstream = await fetch(endpoint.href, {method, body, headers: upstreamHeaders, redirect: "manual", signal: controller.signal});
    if (!upstream.headers.get("Content-Type")?.includes("application/json")) {
      console.warn("Sandbox upstream returned a non-JSON response", url.pathname, upstream.status);
      throw new Error("Invalid response");
    }
    return new Response(upstream.body, {status: upstream.status, headers});
  } catch (error) {
    console.warn("Sandbox lookup failed", url.pathname, error instanceof Error ? error.name : "UnknownError");
    return new Response(JSON.stringify({ok: false, error: "This lookup is temporarily unavailable.", message: "This lookup is temporarily unavailable."}), {status: 502, headers});
  } finally {
    clearTimeout(timer);
  }
}

const premiumDataPaths = new Set([
  "/data/bookshops.json", "/data/charity-shops.json", "/data/markets.json",
  "/data/day-trips/catalogue.json", "/data/day-trips/timetable.json", "/data/premium-places.json", "/data/navigator-places.json"
]);
const premiumToolPaths = new Set([
  "/bookshops/", "/charity-shops/", "/markets/", "/day-trips/", "/home/smart-navigation/", "/home/london-by-mood/"
]);

const pilotEntry = "/pilot-entry/";
const pilotCookie = "__Host-la_pilot";
const pilotLifetime = 7 * 86400;
const pilotEncoder = new TextEncoder();

function pilotDestination(value, origin) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.length > 1200 || /[\\\r\n]/.test(value)) return "/";
  try {
    const destination = new URL(value, origin);
    if (destination.origin === origin && destination.pathname !== pilotEntry) return destination.pathname + destination.search;
  } catch {}
  return "/";
}

function pilotForm(next, failure = false) {
  const hint = failure ? '<p role="alert">That password did not match. Try again.</p>' : "";
  // Encoding the return path also keeps it inert in the form markup.
  return new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Enter the London Advanced sandbox</title>
<style>body{margin:0;background:#f7efed;color:#222;font:16px/1.55 system-ui,sans-serif}main{max-width:34rem;margin:12vh auto 0;padding:1.5rem}h1{font-family:Georgia,serif;font-size:2.3rem;line-height:1.12}label,input,button{display:block}input,button{box-sizing:border-box;min-height:44px;border-radius:4px;font:inherit;margin-top:.45rem;padding:.5rem .75rem}input{width:min(100%,24rem);border:1px solid #45433f}button{background:#21221e;color:white;border:0;margin-top:.9rem}a{color:#54401e}</style>
<main><p>London Advanced</p><h1>Enter the sandbox</h1><p>Use the tester password you were given. This sandbox uses Stripe test payments only.</p>${hint}
<form method="post" action="${pilotEntry}"><input type="hidden" name="next" value="${encodeURIComponent(next)}">
<label for="pilot-password">Tester password</label><input id="pilot-password" type="password" name="password" maxlength="120" required>
<button type="submit">Enter the sandbox</button></form></main></html>`, {status:failure ? 401 : 200, headers:responseHeaders("text/html; charset=utf-8")});
}

function pilotSigningKey(secret) {
  return crypto.subtle.importKey("raw", pilotEncoder.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign","verify"]);
}

async function pilotSignature(key, message) {
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, pilotEncoder.encode(message)));
}

async function readPilotGate(request, secret, now) {
  const token = request.headers.get("Cookie")?.split(/;\s*/).find(value => value.startsWith(pilotCookie + "="))?.slice(pilotCookie.length + 1);
  const parts = /^(\d{10})\.([0-9a-f]{64})$/.exec(token || "");
  if (!parts || +parts[1] <= now || +parts[1] > now + pilotLifetime) return false;
  const signature = Uint8Array.from(parts[2].match(/../g), byte => parseInt(byte,16));
  return crypto.subtle.verify("HMAC", await pilotSigningKey(secret), signature, pilotEncoder.encode("pilot:" + parts[1]));
}

async function submitPilotGate(request, url, secret, now) {
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin ||
      !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get("Content-Type") || "")) {
    return new Response(null, {status:403, headers:responseHeaders("text/plain")});
  }
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, {status:400});
  const decoder = new TextDecoder();
  let body = "", size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 5000) { await reader.cancel(); return new Response(null, {status:413}); }
    body += decoder.decode(value, {stream:true});
  }
  const form = new URLSearchParams(body + decoder.decode());
  let next = "/";
  try { next = pilotDestination(decodeURIComponent(form.get("next") || ""), url.origin); } catch {}
  const candidate = form.get("password");
  if (!candidate || candidate.length > 120) return pilotForm(next, true);
  const key = await pilotSigningKey(secret);
  const proof = await pilotSignature(await pilotSigningKey(candidate), "pilot:check");
  if (!await crypto.subtle.verify("HMAC", key, proof, pilotEncoder.encode("pilot:check"))) return pilotForm(next, true);
  const end = now + pilotLifetime;
  const signature = await pilotSignature(key, "pilot:" + end);
  const token = Array.from(signature, value => value.toString(16).padStart(2, "0")).join("");
  const headers = responseHeaders("text/plain");
  return new Response(null, {status:303, headers:{...headers, Location:next,
    "Set-Cookie":`${pilotCookie}=${end}.${token}; Max-Age=${pilotLifetime}; Path=/; HttpOnly; Secure; SameSite=Lax`}});
}

async function pilotGuard(request, env, url) {
  if (typeof handleMembership !== "function") return null;
  const identity = request.headers.get("oai-authenticated-user-id");
  const owner = Boolean(identity && isSandboxBillingAdmin(env, sandboxMemberEmail(request)));
  if (url.pathname === "/owner-sign-in/" && request.method === "GET") {
    return new Response(null,{status:303,headers:{...responseHeaders("text/plain"),
      Location:"/signin-with-chatgpt?return_to=%2Fadmin%2F"}});
  }
  const ownerRoute = /^\/(?:admin(?:\/|$)|membership\/admin(?:\/|$)|api\/membership\/(?:admin|connect|grant|complimentary|community-review|expiry-test)(?:\/|$))/.test(url.pathname);
  if (ownerRoute) return owner ? null : new Response("Owner access required.", {status:403,headers:responseHeaders("text/plain")});
  if (owner) return null;
  const secret = env.LA_PILOT_PASSWORD || "";
  if (secret.length < 24) {
    return new Response("Tester access is not configured.", {status:503,headers:responseHeaders("text/plain")});
  }
  const now = Math.floor(Date.now()/1000);
  if (url.pathname === pilotEntry) {
    if (request.method === "GET") return pilotForm(pilotDestination(url.searchParams.get("next"), url.origin));
    return submitPilotGate(request, url, secret, now);
  }
  if (await readPilotGate(request, secret, now)) return null;
  if (/^\/(?:api|data)\//.test(url.pathname) || !["GET","HEAD"].includes(request.method)) {
    return billingJSON({error:"Open the sandbox and enter the tester password."}, 401);
  }
  return new Response(null,{status:303,headers:{...responseHeaders("text/plain"),
    Location:pilotEntry + "?next=" + encodeURIComponent(pilotDestination(url.pathname + url.search, url.origin))}});
}

async function previewFetch(request, env) {
  const url = new URL(request.url);
  // Internal demo assets are selected below and are never directly served.
  if (url.pathname.startsWith("/internal-preview/")) return new Response(null, {status:404});
  const gate = await pilotGuard(request, env, url);
  if (gate) return gate;
  if (typeof handleSandboxAccount === "function" && url.pathname.startsWith("/api/account/")) {
    return handleSandboxAccount(request, env, url);
  }
  if (typeof handleMembership === "function" && /^\/api\/membership(?:\/|$)/.test(url.pathname)) {
    return handleMembership(request, env, url);
  }
  const api = lookups.get(url.pathname);
  if (api) return lookup(request, url, api);
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, {status: 405});
  const ownerPage = /^\/(?:admin(?:\/|$)|membership\/admin(?:\/|$))/.test(url.pathname);
  if (ownerPage && typeof handleMembership === "function") {
    if (!request.headers.get("oai-authenticated-user-id") || !isSandboxBillingAdmin(env, sandboxMemberEmail(request))) {
      return new Response("The owner dashboard is private.", {status: 403, headers: responseHeaders("text/plain")});
    }
    if (/^\/membership\/admin\/?$/.test(url.pathname)) return Response.redirect(new URL("/admin/", url.origin), 308);
  }
  const canonical = url.pathname.endsWith("/") ? url.pathname : url.pathname + "/";
  if (!Object.hasOwn(ASSETS, url.pathname) && Object.hasOwn(ASSETS, canonical)) {
    const target = new URL(canonical + url.search, url.origin);
    return Response.redirect(target, 308);
  }
  const hasBilling = typeof handleMembership === "function";
  const premiumPage = hasBilling && premiumToolPaths.has(url.pathname);
  const protectedData = hasBilling && premiumDataPaths.has(url.pathname);
  const access = premiumPage || protectedData ? await accessForTool(request, env) : null;
  let assetPath = url.pathname === "/api/loos" ? "/data/loos.json" : url.pathname;
  if (protectedData && access?.tier !== "premium") assetPath = "/internal-preview" + assetPath;
  else if (url.pathname === "/data/navigator-places.json") assetPath = "/data/premium-places.json";
  const asset = Object.hasOwn(ASSETS, assetPath) ? ASSETS[assetPath] : null;
  if (!asset) return new Response("Page not found", {status: 404, headers: responseHeaders("text/plain")});
  const [type, data] = asset;
  const headers = responseHeaders(type);
  if (request.method === "HEAD") return new Response(null, {headers});
  const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
  const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  if (protectedData) headers["X-LA-Access"] = access.tier;
  if (premiumPage) return new HTMLRewriter().on("body", {
    element(body) { body.setAttribute("data-tool-access", access.tier); }
  }).transform(new Response(body, {headers}));
  return new Response(body, {headers});
}

export default {fetch: previewFetch};
