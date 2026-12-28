import { handleDepartureDesk } from "./departure-desk/index.mjs";
import { coordinator, DD_GROUPS } from "./departure-desk/capacity.mjs";
import { runWorldAccountJobs } from "./members/account-jobs.mjs";
import { handlePublicReviews } from "./members/world-reviews.mjs";
import { handleWorldStudio } from "./members/world-studio.mjs";
import { handleMemberAccount } from "./members/account.mjs";
import { runOwnerReviewNotifications } from "./members/owner-review-alerts.mjs";
import { handleMeteoDressProducts } from "./meteo-dress-products.mjs";
import { handleMeteoDressWeather } from "./meteo-dress-weather.mjs";
import { mergeImport } from "../studio/day-trips/import.mjs";
import { prepareCatalogue } from "../day-trips/catalogue.mjs";
const MAX_BODY_BYTES = 12_000;
const MIN_COMPLETION_MS = 2_000;
const MAX_COMPLETION_MS = 2 * 60 * 60 * 1_000;
const EMAILOCTOPUS_API_ORIGIN = "https://emailoctopus.com";
const SUBSCRIBE_SOURCES = new Set(["homepage", "newsletter-page", "events-page", "footer", "unknown"]);
const ALLOWED_ORIGINS = new Set([
  "https://www.londonadvanced.com",
  "https://londonadvanced.com",
  "https://london-advanced-site.ppastorin.workers.dev"
]);
const DECAP_CALLBACK_PATH = "/api/decap/callback";
const DECAP_STATE_COOKIE = "la_decap_oauth_state";
const PLACES_API_ORIGIN = "https://london-by-mood.ppastorin.workers.dev";
const MEDIA_COMMIT_PATH = "/api/studio/media/commit";
const MEDIA_REPOSITORY = "ppastorin/london-advanced-site";
const MEDIA_BRANCH = "main";
const MEDIA_UPLOAD_BRANCH_PREFIX = "studio-media/";
const MAX_MEDIA_COMMIT_BYTES = 750_000;
const MAX_MEDIA_ENTRIES = 1_000;
const MEDIA_TREE_CHUNK_SIZE = 100;
const GITHUB_WRITE_ATTEMPTS = 3;

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function redirectResponse(request, pathname, status = 303, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: {
      Location: new URL(pathname, request.url).href,
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function wantsJson(request) {
  return request.headers.get("Accept")?.includes("application/json") ?? false;
}

function clean(value, maxLength) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function isValidEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function reject(request, status, code) {
  return wantsJson(request)
    ? jsonResponse({ ok: false, code }, status)
    : redirectResponse(request, "/?contact=error#contact");
}

function rejectSubscription(request, status, code) {
  return wantsJson(request)
    ? jsonResponse({ ok: false, code }, status)
    : redirectResponse(request, "/newsletter/?subscribe=error#signup");
}

function acceptSubscription(request, status = "confirmation_requested") {
  const cookie = "la_subscribe_recent=1; Max-Age=60; Path=/; Secure; HttpOnly; SameSite=Lax";
  return wantsJson(request)
    ? jsonResponse({ ok: true, status }, 200, { "Set-Cookie": cookie })
    : redirectResponse(request, "/newsletter/thanks/", 303, { "Set-Cookie": cookie });
}

export async function handleContact(request, emailBinding, contactConfig = {}) {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "POST" });
  }

  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!origin || (!ALLOWED_ORIGINS.has(origin) && origin !== requestUrl.origin)) {
    return reject(request, 403, "origin_not_allowed");
  }

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_BODY_BYTES) return reject(request, 413, "request_too_large");
  if (request.headers.get("Cookie")?.includes("la_contact_recent=1")) {
    return reject(request, 429, "please_wait");
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return reject(request, 400, "invalid_form");
  }

  if (clean(form.get("_honey"), 200)) {
    return wantsJson(request)
      ? jsonResponse({ ok: true, status: "accepted" })
      : redirectResponse(request, "/thank-you/");
  }

  const name = clean(form.get("name"), 100);
  const email = clean(form.get("email"), 254);
  const message = clean(form.get("message"), 5_000);
  const startedAt = Number(form.get("started_at"));
  const completionTime = Date.now() - startedAt;

  if (name.length < 2 || !isValidEmail(email) || message.length < 10) {
    return reject(request, 400, "invalid_fields");
  }
  if (!Number.isFinite(startedAt) || completionTime < MIN_COMPLETION_MS || completionTime > MAX_COMPLETION_MS) {
    return reject(request, 400, "timing_check_failed");
  }

  const destination = clean(contactConfig.destination, 254);
  const sender = clean(contactConfig.sender, 254);
  if (!emailBinding || typeof emailBinding.send !== "function" || !isValidEmail(destination) || !isValidEmail(sender)) {
    console.error(JSON.stringify({ event: "contact_delivery_error", reason: "configuration_unavailable" }));
    return reject(request, 503, "delivery_unavailable");
  }

  try {
    const delivery = await emailBinding.send({
      to: destination,
      from: { email: sender, name: "London Advanced" },
      replyTo: { email, name },
      subject: "New message from London Advanced",
      text: [
        "New message from the London Advanced website",
        "",
        `Name: ${name}`,
        `Email: ${email}`,
        "",
        "Message:",
        message
      ].join("\n")
    });
    console.log(JSON.stringify({ event: "contact_delivery_accepted", messageId: delivery?.messageId ?? null }));
  } catch (error) {
    console.error(JSON.stringify({
      event: "contact_delivery_error",
      reason: "cloudflare_email_failed",
      code: error?.code ?? "unknown"
    }));
    return reject(request, 502, "delivery_failed");
  }
  const cookie = "la_contact_recent=1; Max-Age=60; Path=/; Secure; HttpOnly; SameSite=Lax";
  return wantsJson(request)
    ? jsonResponse({ ok: true, status: "accepted" }, 200, { "Set-Cookie": cookie })
    : redirectResponse(request, "/thank-you/", 303, { "Set-Cookie": cookie });
}

export async function handleSubscribe(request, env, fetchImpl = fetch) {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "POST" });
  }

  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!origin || (!ALLOWED_ORIGINS.has(origin) && origin !== requestUrl.origin)) {
    return rejectSubscription(request, 403, "origin_not_allowed");
  }

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_BODY_BYTES) return rejectSubscription(request, 413, "request_too_large");
  if (request.headers.get("Cookie")?.includes("la_subscribe_recent=1")) {
    return rejectSubscription(request, 429, "please_wait");
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return rejectSubscription(request, 400, "invalid_form");
  }

  if (clean(form.get("_honey"), 200)) return acceptSubscription(request);

  const email = clean(form.get("email"), 254).toLowerCase();
  const requestedSource = clean(form.get("source"), 40);
  const source = SUBSCRIBE_SOURCES.has(requestedSource) ? requestedSource : "unknown";
  if (!isValidEmail(email)) return rejectSubscription(request, 400, "invalid_email");

  const apiKey = clean(env.EMAILOCTOPUS_API_KEY, 500);
  const listId = clean(env.EMAILOCTOPUS_LIST_ID, 100);
  if (!apiKey || !listId) {
    console.error(JSON.stringify({ event: "newsletter_subscription_error", reason: "configuration_missing" }));
    return rejectSubscription(request, 503, "subscription_unavailable");
  }

  const payload = {
    api_key: apiKey,
    email_address: email
  };
  const sourceField = clean(env.EMAILOCTOPUS_SOURCE_FIELD, 50);
  if (sourceField) payload.fields = { [sourceField]: source };

  let response;
  let result = {};
  try {
    response = await fetchImpl(`${EMAILOCTOPUS_API_ORIGIN}/api/1.6/lists/${encodeURIComponent(listId)}/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    result = await response.json().catch(() => ({}));
  } catch {
    console.error(JSON.stringify({ event: "newsletter_subscription_error", reason: "provider_unreachable" }));
    return rejectSubscription(request, 502, "subscription_failed");
  }

  if (response.ok) {
    console.log(JSON.stringify({ event: "newsletter_subscription_accepted", source }));
    return acceptSubscription(request);
  }

  const providerCode = clean(
    result?.code ?? result?.error?.code ?? result?.errors?.[0]?.code,
    80
  );

  if (response.status === 409 || providerCode === "MEMBER_EXISTS_WITH_EMAIL_ADDRESS") {
    console.log(JSON.stringify({ event: "newsletter_subscription_existing", source }));
    return acceptSubscription(request, "already_registered");
  }

  console.error(JSON.stringify({
    event: "newsletter_subscription_error",
    reason: "provider_rejected",
    code: providerCode || `http_${response.status}`
  }));
  return rejectSubscription(request, 502, "subscription_failed");
}

async function handleLoos(request, env) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  }

  if (env.LOO_DB && typeof env.LOO_DB.prepare === "function") {
    try {
      const result = await env.LOO_DB.prepare(
        `SELECT id,name,category,lat,lon,address,access_mode,fee_pence,fee_note,
                accessible,baby_change,changing_places,radar,opening_hours_json,
                hours_note,location_note,confidence,active,last_verified
         FROM loos WHERE active = 1`
      ).all();
      const loos = (result.results || []).map(row => ({
        ...row,
        accessible: row.accessible == null ? null : Boolean(row.accessible),
        baby_change: row.baby_change == null ? null : Boolean(row.baby_change),
        changing_places: row.changing_places == null ? null : Boolean(row.changing_places),
        radar: row.radar == null ? null : Boolean(row.radar),
        active: Boolean(row.active),
        opening_hours: row.opening_hours_json ? JSON.parse(row.opening_hours_json) : null
      }));
      return jsonResponse({ schema_version: "1.0", count: loos.length, source: "d1", loos }, 200, {
        "Cache-Control": "public, max-age=300"
      });
    } catch (error) {
      console.error(JSON.stringify({ event: "loo_db_error", message: String(error?.message || error) }));
    }
  }

  const seedUrl = new URL("/data/loos.json", request.url);
  const seedResponse = await env.ASSETS.fetch(new Request(seedUrl, request));
  if (!seedResponse.ok) return jsonResponse({ ok: false, code: "loo_data_unavailable" }, 503);
  const body = await seedResponse.text();
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }
  });
}

async function handleCharityShops(request, env) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  return canonicalCollectionResponse(request, env, "/api/charity-shops", "/data/charity-shops.json", "charity_shop_data_unavailable");
}

async function canonicalCollectionResponse(request, env, canonicalPath, fallbackPath, unavailableCode) {
  try {
    const response = await fetch(new URL(canonicalPath, PLACES_API_ORIGIN), {
      headers: { Accept: "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (response.ok) {
      return new Response(await response.text(), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=0, s-maxage=300, must-revalidate",
          "X-London-Advanced-Data-Source": "canonical-d1",
        },
      });
    }
    console.error(JSON.stringify({ event: "canonical_collection_error", path: canonicalPath, status: response.status }));
  } catch (error) {
    console.error(JSON.stringify({ event: "canonical_collection_error", path: canonicalPath, message: String(error?.message || error) }));
  }

  const dataUrl = new URL(fallbackPath, request.url);
  const fallback = await env.ASSETS.fetch(new Request(dataUrl, request));
  if (!fallback.ok) return jsonResponse({ ok: false, code: unavailableCode }, 503);
  return new Response(await fallback.text(), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      "X-London-Advanced-Data-Source": "static-fail-safe",
    }
  });
}

async function handleBookshops(request, env) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  return canonicalCollectionResponse(request, env, "/api/bookshops", "/data/bookshops.json", "bookshop_data_unavailable");
}

async function handleLooGeocode(request, fetchImpl = fetch) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  const url = new URL(request.url);
  const q = clean(url.searchParams.get("q"), 160);
  if (q.length < 2) return jsonResponse({ ok: false, message: "Enter a London place or address." }, 400);

  const endpoint = new URL("https://nominatim.openstreetmap.org/search");
  endpoint.searchParams.set("q", q + ", London, UK");
  endpoint.searchParams.set("format", "jsonv2");
  endpoint.searchParams.set("limit", "5");
  endpoint.searchParams.set("countrycodes", "gb");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("viewbox", "-0.55,51.72,0.35,51.25");
  endpoint.searchParams.set("bounded", "1");

  try {
    const response = await fetchImpl(endpoint, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "LondonAdvanced/1.0 (https://www.londonadvanced.com)"
      },
      cf: { cacheTtl: 86400, cacheEverything: true }
    });
    if (!response.ok) return jsonResponse({ ok: false, message: "Location search is temporarily unavailable." }, 502);
    const results = await response.json();
    const hit = Array.isArray(results) ? results[0] : null;
    if (!hit) return jsonResponse({ ok: false, message: "I couldn't find that place in London." }, 404);
    const lat = Number(hit.lat), lon = Number(hit.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return jsonResponse({ ok: false, message: "I couldn't locate that place." }, 404);
    return jsonResponse({
      ok: true,
      lat,
      lon,
      label: clean(hit.display_name, 180).replace(/, United Kingdom$/, "")
    }, 200, { "Cache-Control": "public, max-age=86400" });
  } catch {
    return jsonResponse({ ok: false, message: "Location search is temporarily unavailable." }, 502);
  }
}

function searchKey(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function locationMergeKey(value) {
  return searchKey(value).replace(/^(?:the|il|lo|la|i|gli|le)\s+/, "");
}

function pluralForm(word) {
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(?:s|x|z|ch|sh)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

function tokenMatches(value, token) {
  const words = searchKey(value).split(" ").filter(Boolean);
  return words.some(word => word === token || word === pluralForm(token) || token === pluralForm(word));
}

function allTokensMatch(value, tokens) {
  return tokens.every(token => tokenMatches(value, token));
}

function locationScore(name, query, supportingText = "", keywords = []) {
  const candidate = searchKey(name);
  const needle = searchKey(query);
  if (candidate === needle) return 1200;
  if (candidate.startsWith(needle) && allTokensMatch(candidate, needle.split(" ").filter(Boolean))) return 800;
  if (allTokensMatch(candidate, needle.split(" ").filter(Boolean))) return 520;
  const tokens = needle.split(" ").filter(Boolean);
  const keywordText = searchKey(keywords.join(" "));
  if (tokens.length && allTokensMatch(keywordText, tokens)) return 420;
  const searchable = `${candidate} ${keywordText} ${searchKey(supportingText)}`;
  return tokens.length && allTokensMatch(searchable, tokens) ? 180 : 0;
}

function locationKeywords(place) {
  const category = String(place.category || "").toUpperCase();
  const text = `${place.name || ""} ${place.hook || ""} ${place.description || ""} ${place.hookIt || ""} ${place.descriptionIt || ""}`;
  const isPub = (category === "FOOD" || category === "BUILDING") && tokenMatches(text, "pub");
  return isPub ? ["pub", "pubs", "public house"] : [];
}

function toolLink(id, locale) {
  const italian = locale === "it";
  const tools = {
    "smart-navigation": italian
      ? ["Navigazione intelligente", "/it/strumenti/navigazione-intelligente/"]
      : ["Smart Navigation", "/home/smart-navigation/"],
    "london-by-mood": italian
      ? ["Londra secondo l’umore", "/it/strumenti/londra-per-umore/"]
      : ["London by Mood", "/home/london-by-mood/"],
    "escape-the-crowds": italian
      ? ["Evita la folla", "/it/strumenti/evita-la-folla/"]
      : ["Escape the Crowds", "/home/escape-the-crowds/"],
    "loo-finder": italian
      ? ["Trova un bagno", "/it/strumenti/trova-un-bagno/"]
      : ["Loo Finder", "/loo/"],
    "charity-shops": italian
      ? ["Negozi solidali", "/it/strumenti/negozi-di-beneficenza/"]
      : ["Charity Shops", "/charity-shops/"],
    "bookshops": italian
      ? ["Librerie", "/it/strumenti/librerie/"]
      : ["Bookshops", "/bookshops/"]
  };
  const [title, url] = tools[id];
  return { id, title, url };
}

async function searchPublishedPlaces(query, locale, fetchImpl) {
  const endpoint = new URL("/api/places", PLACES_API_ORIGIN);
  endpoint.searchParams.set("q", query);
  // The places API deliberately performs a broad substring lookup. Pull enough
  // candidates for this Worker to apply word-aware ranking (so `pub` does not
  // get crowded out by `public`) and to return every genuine matching place.
  endpoint.searchParams.set("limit", "250");
  endpoint.searchParams.set("compact", "1");
  // `pub` is a content type in the imported FOOD catalogue, not a database
  // category of its own. Restrict this intent to entity-bearing categories so
  // hundreds of records containing `public` cannot consume the candidate set.
  if (["pub", "pubs"].includes(searchKey(query))) endpoint.searchParams.set("categories", "FOOD,BUILDING");
  try {
    const response = await fetchImpl(endpoint, {
      headers: { Accept: "application/json" },
      cf: { cacheTtl: 60, cacheEverything: true }
    });
    if (!response.ok) throw new Error(`places_${response.status}`);
    const payload = await response.json();
    return (Array.isArray(payload.places) ? payload.places : []).map(place => {
      const summary = locale === "it"
        ? (place.hookIt || place.descriptionIt || place.hook || place.description || "Luogo presente negli strumenti London Advanced.")
        : (place.hook || place.description || "A place available in the London Advanced tools.");
      const keywords = locationKeywords(place);
      const isCharityShop = String(place.category || "").toUpperCase() === "CHARITY_SHOP";
      return {
        id: `location:${place.id}`,
        type: "location",
        locale,
        title: place.name,
        summary,
        url: toolLink(isCharityShop ? "charity-shops" : "smart-navigation", locale).url,
        tags: [place.category].filter(Boolean),
        keywords,
        content: summary,
        links: isCharityShop
          ? [toolLink("charity-shops", locale), toolLink("smart-navigation", locale)]
          : [
              toolLink("smart-navigation", locale),
              toolLink("london-by-mood", locale),
              toolLink("escape-the-crowds", locale)
            ],
        score: locationScore(place.name, query, summary, keywords),
        source: "places-d1"
      };
    });
  } catch (error) {
    console.error(JSON.stringify({ event: "location_search_upstream_error", source: "places-d1", message: String(error?.message || error) }));
    return [];
  }
}

function escapeLike(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function looSearchRecord(row, query, locale) {
  const detail = [row.address, row.location_note].filter(Boolean).join(" · ");
  return {
    id: `location:loo:${row.id}`,
    type: "location",
    locale,
    title: row.name,
    summary: detail || (locale === "it" ? "Bagno verificato presente in Trova un bagno." : "Verified facility available in Loo Finder."),
    url: toolLink("loo-finder", locale).url,
    links: [toolLink("loo-finder", locale)],
    score: locationScore(row.name, query, detail),
    source: "loo-d1"
  };
}

async function searchLoos(request, env, query, locale) {
  if (env.LOO_DB && typeof env.LOO_DB.prepare === "function") {
    try {
      const needle = `%${escapeLike(query)}%`;
      const result = await env.LOO_DB.prepare(
        `SELECT id,name,address,location_note FROM loos
         WHERE active = 1 AND (name LIKE ? ESCAPE '\\' OR address LIKE ? ESCAPE '\\' OR location_note LIKE ? ESCAPE '\\')
         ORDER BY CASE WHEN lower(name) = lower(?) THEN 0 WHEN lower(name) LIKE lower(?) THEN 1 ELSE 2 END,
                  name COLLATE NOCASE LIMIT 10`
      ).bind(needle, needle, needle, query, `${escapeLike(query)}%`).all();
      return (result.results || []).map(row => looSearchRecord(row, query, locale));
    } catch (error) {
      console.error(JSON.stringify({ event: "location_search_upstream_error", source: "loo-d1", message: String(error?.message || error) }));
    }
  }

  try {
    const seedUrl = new URL("/data/loos.json", request.url);
    const response = await env.ASSETS.fetch(new Request(seedUrl, request));
    if (!response.ok) return [];
    const payload = await response.json();
    const needle = searchKey(query);
    return (payload.loos || [])
      .filter(row => row.active && searchKey(`${row.name} ${row.address || ""} ${row.location_note || ""}`).includes(needle))
      .map(row => looSearchRecord(row, query, locale))
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 10);
  } catch {
    return [];
  }
}

async function searchBookshops(request, env, query, locale) {
  try {
    let response = await fetch(new URL("/api/bookshops", PLACES_API_ORIGIN), {
      headers: { Accept: "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!response.ok) {
      const seedUrl = new URL("/data/bookshops.json", request.url);
      response = await env.ASSETS.fetch(new Request(seedUrl, request));
    }
    if (!response.ok) return [];
    const payload = await response.json();
    const needle = searchKey(query);
    return (payload.shops || [])
      .filter(shop => searchKey([
        shop.name, shop.branch, shop.address, shop.station, shop.type, shop.ownership,
        ...(shop.stock || []), ...(shop.specialisms || []), ...(shop.features || []),
        shop.heritage, shop.heritage_it, shop.description, shop.description_it
      ].join(" ")).includes(needle))
      .map(shop => {
        const summary = locale === "it" ? (shop.description_it || shop.description) : shop.description;
        return {
          id: `location:bookshop:${shop.id}`,
          type: "location",
          locale,
          title: shop.name,
          summary,
          url: toolLink("bookshops", locale).url,
          links: [toolLink("bookshops", locale), toolLink("smart-navigation", locale)],
          score: locationScore(shop.name, query, `${shop.branch} ${summary} ${(shop.specialisms || []).join(" ")}`),
          source: "bookshops-canonical"
        };
      })
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 30);
  } catch {
    return [];
  }
}

function mergeLocationResults(records) {
  const merged = new Map();
  for (const record of records) {
    const key = locationMergeKey(record.title);
    const current = merged.get(key);
    if (!current) {
      merged.set(key, record);
      continue;
    }
    // Same-name venues are not duplicates: London contains genuinely distinct
    // pubs such as The White Swan and White Swan. Merge only across datasets
    // (for example a place record with its matching Loo Finder record).
    if (current.source === record.source) {
      merged.set(`${key}:${record.id}`, record);
      continue;
    }
    const links = new Map([...current.links, ...record.links].map(link => [link.id, link]));
    current.links = [...links.values()];
    current.score = Math.max(current.score, record.score);
    if (record.summary.length > current.summary.length) current.summary = record.summary;
  }
  return [...merged.values()];
}

export async function handleLocationSearch(request, env, fetchImpl = fetch) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  }
  const url = new URL(request.url);
  const query = clean(url.searchParams.get("q"), 48);
  const locale = url.searchParams.get("locale") === "it" ? "it" : "en";
  if (searchKey(query).length < 2) return jsonResponse({ ok: true, query, count: 0, records: [] }, 200);

  const [places, loos, bookshops] = await Promise.all([
    searchPublishedPlaces(query, locale, fetchImpl),
    searchLoos(request, env, query, locale),
    searchBookshops(request, env, query, locale)
  ]);
  const records = mergeLocationResults([...places, ...loos, ...bookshops])
    .filter(record => record.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  return jsonResponse({ ok: true, query, locale, count: records.length, records }, 200, {
    // The upstream compact catalogue is already edge-cached. Do not add a
    // second stale browser/edge layer that can hide newly published places.
    "Cache-Control": "no-store"
  });
}

function randomHex(byteLength = 24) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function decapCallbackHtml(status, payload, targetOrigin = "https://www.londonadvanced.com") {
  const message = `authorization:github:${status}:${JSON.stringify(payload)}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Journal Studio sign-in</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7efed;color:#171717;font:16px system-ui}.card{max-width:420px;padding:32px;border:1px solid rgba(0,0,0,.2);background:#fff}.card strong{display:block;margin-bottom:8px;font:32px Georgia,serif}</style></head><body><div class="card"><strong>${status === "success" ? "Access confirmed" : "Sign-in failed"}</strong><span>${status === "success" ? "Returning to Journal Studio…" : "Close this window and try again."}</span></div><script>const receiveMessage=()=>{window.opener.postMessage(${JSON.stringify(message)},${JSON.stringify(targetOrigin)});window.removeEventListener("message",receiveMessage,false)};window.addEventListener("message",receiveMessage,false);window.opener.postMessage("authorizing:github",${JSON.stringify(targetOrigin)});</script></body></html>`;
}

export async function handleDecapAuth(request, env) {
  if (request.method !== "GET") return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  if (!env.GITHUB_OAUTH_ID || !env.GITHUB_OAUTH_SECRET) {
    return new Response("Journal Studio authentication is not activated yet.", { status: 503 });
  }
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider") || "github";
  if (provider !== "github") return new Response("Invalid provider", { status: 400 });
  const state = randomHex();
  const callback = new URL(`${DECAP_CALLBACK_PATH}?provider=github`, request.url).href;
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", env.GITHUB_OAUTH_ID);
  authorize.searchParams.set("redirect_uri", callback);
  authorize.searchParams.set("scope", "public_repo");
  authorize.searchParams.set("state", state);
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorize.href,
      "Cache-Control": "no-store",
      "Set-Cookie": `${DECAP_STATE_COOKIE}=${state}; Max-Age=600; Path=/api/decap/; Secure; HttpOnly; SameSite=Lax`
    }
  });
}

export async function handleDecapCallback(request, env, fetchImpl = fetch) {
  if (request.method !== "GET") return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "GET" });
  const url = new URL(request.url);
  const state = clean(url.searchParams.get("state"), 128);
  const expectedState = cookieValue(request, DECAP_STATE_COOKIE);
  const clearCookie = `${DECAP_STATE_COOKIE}=; Max-Age=0; Path=/api/decap/; Secure; HttpOnly; SameSite=Lax`;
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Set-Cookie": clearCookie,
    "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"
  };
  if (!state || !expectedState || state !== expectedState) {
    return new Response(decapCallbackHtml("error", { message: "Invalid OAuth state" }), { status: 400, headers });
  }
  const code = clean(url.searchParams.get("code"), 300);
  if (!code || !env.GITHUB_OAUTH_ID || !env.GITHUB_OAUTH_SECRET) {
    return new Response(decapCallbackHtml("error", { message: "Missing OAuth configuration" }), { status: 400, headers });
  }
  const callback = new URL(`${DECAP_CALLBACK_PATH}?provider=github`, request.url).href;
  let tokenResponse;
  try {
    tokenResponse = await fetchImpl("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: env.GITHUB_OAUTH_ID,
        client_secret: env.GITHUB_OAUTH_SECRET,
        code,
        redirect_uri: callback
      })
    });
  } catch {
    return new Response(decapCallbackHtml("error", { message: "GitHub could not be reached" }), { status: 502, headers });
  }
  const tokenPayload = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenPayload.access_token) {
    return new Response(decapCallbackHtml("error", { message: "GitHub rejected the sign-in" }), { status: 502, headers });
  }
  return new Response(decapCallbackHtml("success", { token: tokenPayload.access_token }), { status: 200, headers });
}

function mediaPath(value) {
  const path = String(value || "").trim();
  const parts = path.split("/");
  if (
    path.length > 512 ||
    !/^assets\/(?:instagram|journal|itineraries)\//.test(path) ||
    parts.some(part => !part || part === "." || part === ".." || /[\\\u0000-\u001f]/.test(part)) ||
    !/\.(?:avif|gif|jpe?g|png|webp)$/i.test(path)
  ) return "";
  return path;
}

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "London-Advanced-Studio",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

async function githubMediaRequest(fetchImpl, token, pathname, options = {}) {
  let lastResult = { ok: false, status: 502, payload: { message: "GitHub could not be reached" } };
  const attempts = options.method && options.method !== "GET" ? GITHUB_WRITE_ATTEMPTS : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(`https://api.github.com${pathname}`, {
        ...options,
        headers: { ...githubHeaders(token), ...(options.headers || {}) }
      });
    } catch {
      lastResult = { ok: false, status: 502, payload: { message: "GitHub could not be reached" } };
      if (attempt + 1 < attempts) {
        await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 1_000));
        continue;
      }
      return lastResult;
    }
    const responseText = await response.text().catch(() => "");
    let payload = {};
    try {
      payload = responseText ? JSON.parse(responseText) : {};
    } catch {
      payload = {};
    }
    lastResult = {
      ok: response.ok,
      status: response.status,
      payload,
      retryAfter: Number(response.headers.get("Retry-After") || 0),
      requestId: response.headers.get("X-GitHub-Request-Id") || ""
    };
    if (response.ok) return lastResult;
    const message = String(payload.message || "").toLowerCase();
    const retryable = response.status === 429 || response.status >= 500 ||
      (response.status === 403 && (message.includes("rate limit") || message.includes("temporarily")));
    if (!retryable || attempt + 1 >= attempts) return lastResult;
    const delay = Math.max(lastResult.retryAfter * 1_000, (attempt + 1) * 1_500);
    await new Promise(resolve => setTimeout(resolve, Math.min(delay, 10_000)));
  }
  return lastResult;
}

async function createMediaTree(fetchImpl, token, baseTreeSha, treeElements) {
  let nextBaseTreeSha = baseTreeSha;
  for (let offset = 0; offset < treeElements.length; offset += MEDIA_TREE_CHUNK_SIZE) {
    const chunk = treeElements.slice(offset, offset + MEDIA_TREE_CHUNK_SIZE);
    const result = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/trees`, {
      method: "POST",
      body: JSON.stringify({ base_tree: nextBaseTreeSha, tree: chunk })
    });
    if (!result.ok) return { ...result, chunkStart: offset, chunkSize: chunk.length };
    nextBaseTreeSha = result.payload.sha;
  }
  return { ok: true, status: 201, payload: { sha: nextBaseTreeSha } };
}

function mediaCommitError(code, message, status = 400) {
  return jsonResponse({ ok: false, code, message }, status);
}

function mediaUploadBranchName() {
  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const suffix = crypto.randomUUID().slice(0, 8);
  return `${MEDIA_UPLOAD_BRANCH_PREFIX}${timestamp}-${suffix}`;
}

export async function handleMediaCommit(request, fetchImpl = fetch) {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, { Allow: "POST" });
  }
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!origin || (!ALLOWED_ORIGINS.has(origin) && origin !== requestUrl.origin)) {
    return mediaCommitError("origin_not_allowed", "This request did not come from London Advanced Studio.", 403);
  }
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_MEDIA_COMMIT_BYTES) {
    return mediaCommitError("request_too_large", "The batch contains too many paths for one commit.", 413);
  }
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return mediaCommitError("authentication_required", "Reconnect GitHub and try again.", 401);

  let rawBody;
  try {
    rawBody = await request.text();
    if (rawBody.length > MAX_MEDIA_COMMIT_BYTES) throw new Error("too_large");
  } catch (error) {
    return mediaCommitError(
      error.message === "too_large" ? "request_too_large" : "invalid_json",
      error.message === "too_large" ? "The batch contains too many paths for one commit." : "The upload request could not be read.",
      error.message === "too_large" ? 413 : 400
    );
  }
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return mediaCommitError("invalid_json", "The upload request is not valid JSON.");
  }
  if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length > MAX_MEDIA_ENTRIES) {
    return mediaCommitError("invalid_entries", `A batch must contain between 1 and ${MAX_MEDIA_ENTRIES} images.`);
  }
  const seen = new Set();
  const entries = [];
  for (const entry of body.entries) {
    const path = mediaPath(entry?.path);
    const sha = String(entry?.sha || "").toLowerCase();
    if (!path || !/^[0-9a-f]{40}$/.test(sha) || seen.has(path)) {
      return mediaCommitError("invalid_entries", "One or more image paths or blob references are invalid.");
    }
    seen.add(path);
    entries.push({ path, sha });
  }
  const allowOverwrite = body.allowOverwrite === true;
  const message = clean(body.message, 120) || `media: add ${entries.length} Instagram images`;

  const repository = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}`);
  if (!repository.ok) {
    const status = repository.status === 401 ? 401 : 502;
    return mediaCommitError("github_access_failed", repository.payload.message || "GitHub access could not be verified.", status);
  }
  if (!repository.payload.permissions?.push) {
    return mediaCommitError("permission_denied", "This GitHub account cannot update London Advanced.", 403);
  }

  const reference = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/ref/heads/${MEDIA_BRANCH}`);
  if (!reference.ok) return mediaCommitError("github_read_failed", reference.payload.message || "The main branch could not be read.", 502);
  const baseCommitSha = reference.payload.object?.sha;
  const baseCommit = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/commits/${baseCommitSha}`);
  if (!baseCommit.ok || !baseCommit.payload.tree?.sha) {
    return mediaCommitError("github_read_failed", baseCommit.payload.message || "The current website tree could not be read.", 502);
  }
  const existingTree = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/trees/${baseCommit.payload.tree.sha}?recursive=1`);
  if (!existingTree.ok || existingTree.payload.truncated) {
    return mediaCommitError("github_read_failed", "The current website file list could not be checked safely.", 502);
  }
  const existingPaths = new Set((existingTree.payload.tree || []).filter(item => item.type === "blob").map(item => item.path));
  const conflicts = entries.filter(entry => existingPaths.has(entry.path) || existingPaths.has(`dist/${entry.path}`));
  if (conflicts.length && !allowOverwrite) {
    return mediaCommitError(
      "path_conflict",
      `${conflicts.length} selected path${conflicts.length === 1 ? " already exists" : "s already exist"}. Enable replacements only if that is intentional.`,
      409
    );
  }

  const treeElements = entries.flatMap(entry => [
    { path: entry.path, mode: "100644", type: "blob", sha: entry.sha },
    { path: `dist/${entry.path}`, mode: "100644", type: "blob", sha: entry.sha }
  ]);
  const tree = await createMediaTree(fetchImpl, token, baseCommit.payload.tree.sha, treeElements);
  if (!tree.ok) {
    if (tree.status === 422) {
      return mediaCommitError("missing_blobs", "Some image data has not reached GitHub yet.", 409);
    }
    const detail = tree.payload.message || `GitHub could not create the image tree (HTTP ${tree.status}).`;
    return mediaCommitError("tree_failed", detail, 502);
  }
  const commit = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.payload.sha, parents: [baseCommitSha] })
  });
  if (!commit.ok) return mediaCommitError("commit_failed", commit.payload.message || "GitHub could not create the commit.", 502);
  const uploadBranch = mediaUploadBranchName();
  const branch = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/git/refs`, {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/${uploadBranch}`, sha: commit.payload.sha })
  });
  if (!branch.ok) {
    return mediaCommitError("branch_failed", branch.payload.message || "GitHub could not create the protected upload branch.", 502);
  }
  const pullRequest = await githubMediaRequest(fetchImpl, token, `/repos/${MEDIA_REPOSITORY}/pulls`, {
    method: "POST",
    body: JSON.stringify({
      title: message,
      head: uploadBranch,
      base: MEDIA_BRANCH,
      body: "Studio media upload. The pull request will merge automatically after the required production safety checks pass."
    })
  });
  if (!pullRequest.ok) {
    return mediaCommitError("pull_request_failed", pullRequest.payload.message || "GitHub could not submit the media upload for validation.", 502);
  }
  return jsonResponse({
    ok: true,
    count: entries.length,
    commitSha: commit.payload.sha,
    commitUrl: `https://github.com/${MEDIA_REPOSITORY}/commit/${commit.payload.sha}`,
    pullRequestNumber: pullRequest.payload.number,
    pullRequestUrl: pullRequest.payload.html_url,
    status: "validation_pending"
  });
}

export async function handleDayTripsImport(request, fetchImpl = fetch) {
  if(request.method !== 'POST') return jsonResponse({ok:false,message:'Use POST.'},405);
  if(!ALLOWED_ORIGINS.has(request.headers.get('Origin'))) return jsonResponse({ok:false,message:'Studio origin required.'},403);
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /,'');
  if(!token) return jsonResponse({ok:false,message:'Connect GitHub first.'},401);
  const raw = await request.text();
  if(new TextEncoder().encode(raw).length > 1_000_000) return jsonResponse({ok:false,message:'Import exceeds 1 MB.'},413);
  let body; try {body=JSON.parse(raw);} catch {return jsonResponse({ok:false,message:'Invalid JSON.'},400);}
  const repo = `/repos/${MEDIA_REPOSITORY}`;
  const access = await githubMediaRequest(fetchImpl,token,repo);
  if(!access.ok || !access.payload.permissions?.push) return jsonResponse({ok:false,message:'GitHub write access required.'},403);
  if(body.action === 'discover') {
    const q = clean(body.query,200);
    if(!q) return jsonResponse({ok:true,matches:[]});
    const target = new URL('https://nominatim.openstreetmap.org/search');
    target.search = new URLSearchParams({q,format:'jsonv2',countrycodes:'gb',limit:'3',addressdetails:'1',extratags:'1'}).toString();
    try {
      const response = await fetchImpl(target,{headers:{'User-Agent':'LondonAdvanced/1.0 (https://www.londonadvanced.com)','Accept':'application/json'},cf:{cacheTtl:86400,cacheEverything:true}});
      if(!response.ok) throw new Error('Location discovery is temporarily unavailable. Your CSV can still be saved as a draft.');
      const hits = await response.json();
      return jsonResponse({ok:true,matches:hits.map(hit=>({name:hit.name || hit.display_name.split(',')[0],label:hit.display_name,point:[Number(hit.lon),Number(hit.lat)],website:hit.extratags?.website || hit.extratags?.['contact:website'] || '',type:hit.type,source:`https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,parent:hit.address?.town || hit.address?.city || hit.address?.village || '',themes:({village:['villages'],hamlet:['villages'],museum:['culture'],castle:['heritage'],church:['heritage'],cathedral:['heritage'],garden:['gardens'],nature_reserve:['nature'],beach:['coast'],forest:['nature','hiking']})[hit.type] || []}))});
    } catch(error) {return jsonResponse({ok:false,message:error.message},502);}
  }
  if(body.action !== 'save' || !Array.isArray(body.candidates) || !body.candidates.length || body.candidates.length>500) return jsonResponse({ok:false,message:'Choose between 1 and 500 rows.'},400);
  try {
    const get = async path => {const r=await githubMediaRequest(fetchImpl,token,repo+path);if(!r.ok) throw new Error(r.payload.message||'GitHub read failed.');return r.payload;};
    const post = async (path,data) => {const r=await githubMediaRequest(fetchImpl,token,repo+path,{method:'POST',body:JSON.stringify(data)});if(!r.ok) throw new Error(r.payload.message||'GitHub save failed.');return r.payload;};
    const ref=await get('/git/ref/heads/main'), head=ref.object.sha;
    const commit=await get('/git/commits/'+head);
    const file=await get('/contents/content/day-trips/catalogue.json?ref='+head);
    const decode = value => new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g,'')),c=>c.charCodeAt(0)));
    const current=JSON.parse(decode(file.content));
    const result=mergeImport(current,body.candidates);
    prepareCatalogue(result.catalogue);
    const bytes = new TextEncoder().encode(JSON.stringify(body.candidates));
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    const batchId=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('').slice(0,20);
    const branch='studio-day-trips/import-'+batchId;
    const existing=await githubMediaRequest(fetchImpl,token,repo+'/git/ref/heads/'+branch);
    if(existing.ok){
      const pulls=await get('/pulls?state=all&head='+encodeURIComponent('ppastorin:'+branch));
      if(pulls[0]?.html_url)return jsonResponse({ok:true,url:pulls[0].html_url,added:0,pending:result.pending.length,alreadySaved:true});
      return jsonResponse({ok:false,message:'This import already has a saved branch. Review it in GitHub before saving again.'},409);
    }
    if(existing.status!==404)throw new Error('Could not check whether this batch was already saved.');
    const batch={schemaVersion:1,id:batchId,filename:clean(body.filename,200),createdAt:new Date().toISOString(),status:'review',candidates:body.candidates,pending:result.pending};
    const entries=[{path:`content/day-trips/imports/${batchId}.json`,content:JSON.stringify(batch,null,2)+'\n',mode:'100644',type:'blob'}];
    const added=result.catalogue.destinations.length+result.catalogue.pois.length-current.destinations.length-current.pois.length;
    if(added) entries.push(...['content/day-trips/catalogue.json','dist/data/day-trips/catalogue.json'].map(path=>({path,content:JSON.stringify(result.catalogue,null,2)+'\n',mode:'100644',type:'blob'})));
    const tree=await post('/git/trees',{base_tree:commit.tree.sha,tree:entries});
    const next=await post('/git/commits',{message:'day trips: import '+clean(body.filename,100),tree:tree.sha,parents:[head]});
    await post('/git/refs',{ref:'refs/heads/'+branch,sha:next.sha});
    const pull=await post('/pulls',{title:'Day Trips CSV import: '+clean(body.filename,100),head:branch,base:'main',draft:true,body:`CSV discovery batch. ${added} complete records added; ${result.pending.length} incomplete discoveries preserved for enrichment. Validate location matches, categories, destination/POI relationships and transport before publishing. New destinations remain in transport review.`});
    return jsonResponse({ok:true,url:pull.html_url,added,pending:result.pending.length});
  } catch(error) {return jsonResponse({ok:false,message:error.message},502);}
}

export default {
  scheduled(_event, env, ctx) {
    ctx.waitUntil(runWorldAccountJobs(env));
    ctx.waitUntil(runOwnerReviewNotifications(env));
    for (const group of DD_GROUPS) ctx.waitUntil(Promise.resolve().then(() => coordinator(env, group).maintenance(group)).catch(() => console.error(JSON.stringify({ event: "departure_desk_maintenance_unavailable", group }))));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/world-cuisines/")) return handlePublicReviews(request, env);
    if (url.pathname === "/studio/world-cuisines" || url.pathname.startsWith("/studio/world-cuisines/")) {
      return handleWorldStudio(request, env);
    }
    if (url.pathname.startsWith("/api/account/departure-desk/")) return handleDepartureDesk(request, env, { requireShared: true, authenticate: sessionRequest => handleMemberAccount(sessionRequest, env) });
    if (url.pathname.startsWith("/api/account/")) {
      const response = await handleMemberAccount(request, env);
      if (request.method === "POST" && url.pathname === "/api/account/submit-review" && response.ok && ctx?.waitUntil) {
        ctx.waitUntil(runOwnerReviewNotifications(env));
      }
      return response;
    }
    if (url.pathname === '/api/studio/day-trips/import') return handleDayTripsImport(request);
    if (url.pathname === "/api/meteo-dress-products") return handleMeteoDressProducts(request, env);
    if (url.pathname === "/api/meteo-dress-weather") return handleMeteoDressWeather(request, env);
    if (url.pathname === "/api/contact") {
      return handleContact(request, env.CONTACT_EMAIL, {
        destination: env.CONTACT_DESTINATION,
        sender: env.CONTACT_SENDER
      });
    }
    if (url.pathname === "/api/subscribe") return handleSubscribe(request, env);
    if (url.pathname === "/api/loos") return handleLoos(request, env);
    if (url.pathname === "/api/loo-geocode") return handleLooGeocode(request);
    if (url.pathname === "/api/charity-shops") return handleCharityShops(request, env);
    if (url.pathname === "/api/charity-geocode") return handleLooGeocode(request);
    if (url.pathname === "/api/bookshops") return handleBookshops(request, env);
    if (url.pathname === "/api/bookshop-geocode") return handleLooGeocode(request);
    if (url.pathname === "/api/search-locations") return handleLocationSearch(request, env);
    if (url.pathname === "/api/decap/auth") return handleDecapAuth(request, env);
    if (url.pathname === DECAP_CALLBACK_PATH) return handleDecapCallback(request, env);
    if (url.pathname === MEDIA_COMMIT_PATH) return handleMediaCommit(request);
    return env.ASSETS.fetch(request);
  }
};
