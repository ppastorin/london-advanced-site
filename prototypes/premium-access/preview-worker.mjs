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

async function previewFetch(request, env) {
  const url = new URL(request.url);
  // Internal demo assets are selected below and are never directly served.
  if (url.pathname.startsWith("/internal-preview/")) return new Response(null, {status:404});
  if (typeof handleSandboxAccount === "function" && url.pathname.startsWith("/api/account/")) {
    if (!request.headers.get("oai-authenticated-user-id")) return billingJSON({error:"Sign in to the private preview."}, 401);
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
