const DATA = window.LONDON_ADVANCED;
const KOFI_URL = (document.querySelector("#site")?.dataset?.kofiUrl || window.LONDON_ADVANCED_CONFIG?.kofiUrl);

const icons = {
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4m-9 7h3m4 0h3m-10 4h3"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
  crowd: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c.4-4 2.2-6 5.5-6s5.1 2 5.5 6M14 15c3.8-.8 6.1 1 6.8 4.5"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5V5h16v2.5a3 3 0 0 0 0 6V16H4v-2.5a3 3 0 0 0 0-6Z"/><path d="M12 6.5v8"/></svg>',
  route: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18h3a3 3 0 0 0 3-3V9a3 3 0 0 1 3-3"/></svg>',
  spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/></svg>',
  loo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8M9 4v5a3 3 0 0 0 6 0V4M7 20h10M9 13v7M15 13v7"/><circle cx="12" cy="9" r="5"/></svg>',
  charity: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-1 12H5L4 8Z"/><path d="M8 8a4 4 0 0 1 8 0M9 13h6M9 16h4"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5A3.5 3.5 0 0 1 6.5 2H11v18H6.5A3.5 3.5 0 0 0 3 23V5.5Z"/><path d="M21 5.5A3.5 3.5 0 0 0 17.5 2H13v18h4.5A3.5 3.5 0 0 1 21 23V5.5Z"/></svg>',
  cuisine: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M6 12h12M12 6c1.7 1.8 2.5 3.8 2.5 6S13.7 16.2 12 18M12 6c-1.7 1.8-2.5 3.8-2.5 6s.8 4.2 2.5 6M3 4v5c0 1.1.9 2 2 2v9M21 4c-2 0-3 2-3 4v4h3V4Zm0 8v8"/></svg>',
  departures: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M8 18l-2 3m10-3 2 3M8 14h.01M16 14h.01M9 6h6"/></svg>'
};

function icon(name) {
  return `<span class="app-icon">${icons[name]}</span>`;
}

const visualMotifs = {
  calendar: `<svg class="charity-shop-graphic" viewBox="0 0 184 88" aria-hidden="true"><rect x="35" y="10" width="114" height="70" rx="5"/><path d="M35 31h114M62 2v17m60-17v17M54 47h17m13 0h17m13 0h17M54 63h17m13 0h17"/></svg>`,
  pulse: `<div class="signal-chart" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="visual-chip">LIVE</span>`,
  crowd: `<div class="crowd-field" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="visual-chip">NOW +3H</span>`,
  ticket: `<div class="ticket-graphic" aria-hidden="true"><span>ZONES 1–2</span><b>£</b><small>FARE CHECK</small></div>`,
  route: `<svg class="route-map" viewBox="0 0 220 100" aria-hidden="true"><path d="M12 77c28 0 28-49 58-49s26 51 57 51 31-55 78-55"/><circle cx="12" cy="77" r="6"/><circle cx="205" cy="24" r="6"/></svg><span class="route-label route-a">A</span><span class="route-label route-b">B</span>`,
  spark: `<div class="mood-orbit" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="mood-word mood-one">QUIET</span><span class="mood-word mood-two">CURIOUS</span>`,
  loo: `<svg class="loo-route-graphic" viewBox="0 0 184 88" aria-hidden="true"><path class="loo-route-line" d="M10 70C34 64 35 39 59 39s29 28 54 21 16-10 27-12"/><circle class="loo-route-start" cx="10" cy="70" r="5"/><path class="loo-route-pin" d="M151 12c-12.2 0-22 9.8-22 22 0 16.5 22 38 22 38s22-21.5 22-38c0-12.2-9.8-22-22-22Z"/><circle class="loo-route-core" cx="151" cy="34" r="7"/></svg>`,
  charity: `<svg class="charity-shop-graphic" viewBox="0 0 184 88" aria-hidden="true"><path d="M25 29h134l-8 47H33l-8-47Z"/><path d="M57 29c0-22 70-22 70 0M52 48h80M52 61h54"/><circle cx="145" cy="17" r="8"/></svg>`,
  book: `<svg class="charity-shop-graphic" viewBox="0 0 184 88" aria-hidden="true"><path d="M16 18c25-7 50-3 76 10v48C66 63 41 59 16 66V18Z"/><path d="M168 18c-25-7-50-3-76 10v48c26-13 51-17 76-10V18Z"/><path d="M33 32c14-2 27 0 41 6M33 45c14-2 27 0 41 6M151 32c-14-2-27 0-41 6M151 45c-14-2-27 0-41 6"/></svg>`,
  cuisine: `<svg class="cuisine-globe" viewBox="0 0 184 88" aria-hidden="true"><circle cx="104" cy="44" r="34"/><path d="M70 44h68M104 10c13 11 19 22 19 34s-6 23-19 34M104 10C91 21 85 32 85 44s6 23 19 34M46 15v27c0 8 6 14 14 14v23M29 15v14m9-14v14m-18-14v14c0 7 6 13 13 13h5"/></svg>`,
  departures: `<svg class="departure-board-graphic" viewBox="0 0 184 88" aria-hidden="true"><rect x="9" y="9" width="166" height="70" rx="5"/><path d="M22 27h34m16 0h71M22 44h47m16 0h58M22 61h39m17 0h65"/><circle cx="156" cy="27" r="3"/><circle cx="156" cy="44" r="3"/><circle cx="156" cy="61" r="3"/></svg>`
};

function appCards() {
  return DATA.apps.map((app, index) => `
    <a class="app-card app-${index + 1}" href="${app.href}" data-track="app:${app.name}">
      <div class="app-visual visual-${app.icon}">
        ${icon(app.icon)}
        <span class="app-number">${String(index + 1).padStart(2, "0")}</span>
        ${visualMotifs[app.icon] || ""}
      </div>
      <div class="app-copy">
        <span class="app-short">${app.short}</span>
        <h3>${app.name}</h3>
        <p>${app.description}</p>
        <span class="app-action">Open tool <b aria-hidden="true">→</b></span>
      </div>
    </a>`).join("");
}

function storyCards() {
  return DATA.stories.map(story => `
    <article class="story-card">
      <span>${story.category}</span>
      <h3>${story.title}</h3>
      <p>${story.text}</p>
      <a href="${DATA.links.guideLanding}" data-track="story:${story.title}">Find it in the guide <b aria-hidden="true">→</b></a>
    </article>`).join("");
}

function socialLinks() {
  return `<div class="social-links">
    <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="social:facebook">Facebook group ↗</a>
    <a href="${DATA.links.instagram}" target="_blank" rel="noopener" data-track="social:instagram">Instagram ↗</a>
  </div>`;
}

function toolMenuLinks() {
  return DATA.apps.map(app => `
    <a href="${app.href}" data-track="app-menu:${app.name}">
      <span>${app.short}</span>
      <strong>${app.name}</strong>
    </a>`).join("");
}

function communityMenuLinks() {
  return `
    <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="social:menu-facebook">
      <span>Join the discussion</span>
      <strong>Facebook group ↗</strong>
    </a>
    <a href="${DATA.links.instagram}" target="_blank" rel="noopener" data-track="social:menu-instagram">
      <span>Follow the photography</span>
      <strong>Instagram ↗</strong>
    </a>`;
}

function projectMenuLinks() {
  return `<a href="/about/" data-track="project:about">
      <span>The person and purpose</span>
      <strong>About</strong>
    </a>
    <a href="/methodology/" data-track="project:methodology">
      <span>Sources, decisions and limits</span>
      <strong>Methodology</strong>
    </a>
    <a href="/press/" data-track="project:press">
      <span>Information, facts and media assets</span>
      <strong>Press &amp; media</strong>
    </a>`;
}

function mobileMenuContent() {
  return `
    <p class="mobile-menu-heading">Tools</p>
    ${toolMenuLinks()}
    <p class="mobile-menu-heading">Explore</p>
    <a href="${DATA.links.guideLanding}" data-track="guide:mobile-menu">
      <span>The Other London</span>
        <strong>Guide</strong>
    </a>
    <details class="mobile-week-menu" data-events-nav>
      <summary><span>Weekend selections</span><strong>This week</strong></summary>
      <div>
        <a href="#events" data-track="events:mobile-highlights" hidden>
          <span>Three featured selections</span>
          <strong>Highlights</strong>
        </a>
        <a href="/events/" data-track="events:mobile-all">
          <span>The complete weekend edit</span>
          <strong>All events</strong>
        </a>
      </div>
    </details>
    <button class="mobile-section-link" type="button" data-scroll-target="journal">
      <span>Places and ideas</span>
      <strong>Journal</strong>
    </button>
    <a href="/newsletter/" data-track="newsletter:mobile-menu">
      <span>Useful London, occasionally</span>
      <strong>Newsletter</strong>
    </a>
    <a href="#contact">
      <span>Questions and suggestions</span>
      <strong>Contact me</strong>
    </a>
    <p class="mobile-menu-heading">Project</p>
    ${projectMenuLinks()}
    <p class="mobile-menu-heading">Community</p>
    ${communityMenuLinks()}`;
}

function eventsSection() {
  return `
    <section id="events" class="events-section section-wrap" hidden>
      <div class="section-heading horizontal events-heading">
        <div><span>02 / Twice-weekly edit</span><h2>THIS WEEK,<br><em>BEYOND THE OBVIOUS</em></h2></div>
        <p>Three free or unusually good-value London events, selected for access, local character and a story worth following.</p>
      </div>
      <div class="events-grid" data-events-feed aria-live="polite"></div>
      <div class="events-footer">
        <span data-events-updated>Updated Sunday and Thursday</span>
        <div class="events-footer-links">
          <a class="events-all-link" href="/events/" data-events-all data-track="events:all">See the complete edit <span aria-hidden="true">→</span></a>
          <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="events:facebook">Discuss in the Facebook group →</a>
        </div>
      </div>
    </section>`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  })[character]);
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function safeTicketmasterAffiliateUrl(value) {
  const safeUrl = safeHttpsUrl(value);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  if (url.hostname !== "ticketmaster.evyy.net" || url.pathname !== "/c/7729619/1965662/24023") return null;
  const destination = safeHttpsUrl(url.searchParams.get("u"));
  if (!destination) return null;
  const destinationHost = new URL(destination).hostname;
  return ["ticketmaster.co.uk", "www.ticketmaster.co.uk"].includes(destinationHost) ? safeUrl : null;
}

function formatEventDate(event) {
  const start = new Date(event.start);
  const end = new Date(event.end);
  const date = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London"
  });
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/London"
  });
  const dayKey = value => new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/London"
  }).format(value);
  if (dayKey(start) === dayKey(end)) return `${date.format(start)} · ${time.format(start)}–${time.format(end)}`;
  return `${date.format(start)} – ${date.format(end)}`;
}

function bookingLabel(booking) {
  if (booking.required) return "Booking required";
  if (booking.status === "recommended") return "Booking recommended";
  return "Drop in";
}

function renderEventCard(event, index) {
  const officialUrl = safeHttpsUrl(event.official_url);
  if (!officialUrl) return "";
  const bookingUrl = safeHttpsUrl(event.booking?.url);
  const affiliateUrl = safeTicketmasterAffiliateUrl(event.booking?.affiliate_url);
  const actionUrl = affiliateUrl || bookingUrl || officialUrl;
  const actionLabel = affiliateUrl ? "Ad · Book on Ticketmaster" : "Check details";
  const actionRel = affiliateUrl ? "sponsored noopener noreferrer" : "noopener noreferrer";
  const affiliateNote = affiliateUrl
    ? '<p class="affiliate-note">We may earn a commission at no extra cost to you.</p>'
    : "";
  return `
    <article class="event-card">
      <div class="event-card-top">
        <span class="event-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="event-price">${escapeHtml(event.price.display)}</span>
      </div>
      <p class="event-date">${escapeHtml(formatEventDate(event))}</p>
      <h3>${escapeHtml(event.title_en)}</h3>
      <p class="event-summary">${escapeHtml(event.summary_en)}</p>
      <dl class="event-details">
        <div><dt>Where</dt><dd>${escapeHtml(event.venue.name)}, ${escapeHtml(event.venue.borough)}</dd></div>
        <div><dt>Access</dt><dd>${escapeHtml(bookingLabel(event.booking))}</dd></div>
      </dl>
      <div class="event-action-group">
        <a class="event-action" href="${escapeHtml(actionUrl)}" target="_blank" rel="${actionRel}" data-track="event:${escapeHtml(event.id)}">${actionLabel} <span aria-hidden="true">↗</span></a>
        ${affiliateNote}
      </div>
    </article>`;
}

function activeDigest(data, now = new Date()) {
  if (!data || data.schema_version !== "1.1" || !Array.isArray(data.events) || !Array.isArray(data.homepage_event_ids)) return [];
  const londonDate = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/London"
  }).format(now);
  if (londonDate < data.valid_from || londonDate > data.valid_until) return [];
  const activeEvents = data.events.filter(event =>
    event.publication_status === "approved" &&
    Number.isInteger(event.advanced?.score) && event.advanced.score >= 7 &&
    Date.parse(event.publish_at) <= now.getTime() &&
    Date.parse(event.expire_at) > now.getTime()
  );
  const byId = new Map(activeEvents.map(event => [event.id, event]));
  return data.homepage_event_ids.map(id => byId.get(id)).filter(Boolean).slice(0, 3);
}

async function loadEvents() {
  const section = document.querySelector("#events");
  const feed = section?.querySelector("[data-events-feed]");
  if (!section || !feed) return;
  const highlightLinks = document.querySelectorAll('[data-events-nav] [data-track$="-highlights"]');
  try {
    const response = await fetch("/data/events.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Events feed returned ${response.status}`);
    const data = await response.json();
    const hostname = window.location.hostname;
    const localPreview = ["localhost", "127.0.0.1"].includes(hostname);
    const cloudflarePreview = hostname.endsWith(".workers.dev") &&
      hostname.includes("-london-advanced-site.") &&
      hostname !== "london-advanced-site.ppastorin.workers.dev";
    const demoRequested = new URLSearchParams(window.location.search).get("events-demo") === "1";
    const previewTime = demoRequested && (localPreview || cloudflarePreview)
      ? new Date(`${data.valid_from}T12:00:00Z`)
      : new Date();
    const events = activeDigest(data, previewTime);
    if (!events.length) {
      feed.innerHTML = "";
      section.hidden = true;
      highlightLinks.forEach(link => { link.hidden = true; });
      return;
    }
    feed.innerHTML = events.map(renderEventCard).join("");
    const updated = new Date(data.generated_at);
    section.querySelector("[data-events-updated]").textContent = `Last edited ${new Intl.DateTimeFormat("en-GB", {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London"
    }).format(updated)} · London time`;
    const allLink = section.querySelector("[data-events-all]");
    const activeCount = data.events.filter(event =>
      event.publication_status === "approved" &&
      Date.parse(event.publish_at) <= previewTime.getTime() &&
      Date.parse(event.expire_at) > previewTime.getTime()
    ).length;
    allLink.innerHTML = `See all ${activeCount} weekend pick${activeCount === 1 ? "" : "s"} <span aria-hidden="true">→</span>`;
    if (demoRequested && (localPreview || cloudflarePreview)) allLink.href = "/events/?events-demo=1";
    section.hidden = false;
    highlightLinks.forEach(link => { link.hidden = false; });
    bindTracking(feed);
  } catch (error) {
    console.warn("London Advanced events feed is unavailable.", error);
  }
}

function render() {
  const site = document.querySelector("#site");
  if (!site) return;
  if (!site.innerHTML.trim()) site.innerHTML = `<main id="top">
    <header class="site-nav">
      <a class="wordmark" href="#top" aria-label="London Advanced home — back to top">
        <svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="15.5"/>
          <path class="brand-needle" d="m23.7 10.3-3.2 10.2-10.2 3.2 3.2-10.2 10.2-3.2Z"/>
          <circle class="brand-centre" cx="18" cy="18" r="2.2"/>
        </svg>
        <span class="brand-name">London Advanced</span>
      </a>
      <nav class="desktop-nav" aria-label="Main navigation">
        <details class="nav-dropdown tools-menu">
          <summary>Tools</summary>
          <div class="nav-menu-panel tools-menu-panel">${toolMenuLinks()}</div>
        </details>
        <a href="${DATA.links.guideLanding}" data-track="guide:menu">Guide</a>
        <details class="nav-dropdown week-menu" data-events-nav>
          <summary>This week</summary>
          <div class="nav-menu-panel week-menu-panel">
            <a href="#events" data-track="events:menu-highlights" hidden>
              <span>Three featured selections</span>
              <strong>Highlights</strong>
            </a>
            <a href="/events/" data-track="events:menu-all">
              <span>The complete weekend edit</span>
              <strong>All events</strong>
            </a>
          </div>
        </details>
        <button class="nav-section-button" type="button" data-scroll-target="journal">Journal</button>
        <a class="newsletter-nav" href="/newsletter/" data-track="newsletter:menu">Newsletter</a>
        <a class="contact-nav" href="#contact">Contact</a>
        <details class="nav-dropdown project-menu">
          <summary>Project</summary>
          <div class="nav-menu-panel project-menu-panel">${projectMenuLinks()}</div>
        </details>
        <details class="nav-dropdown community-menu">
          <summary>Community</summary>
          <div class="nav-menu-panel community-menu-panel">${communityMenuLinks()}</div>
        </details>
        <a class="language-switch" href="${DATA.links.home === '/it/' ? '/' : '/it/'}" lang="${DATA.links.home === '/it/' ? 'en' : 'it'}" hreflang="${DATA.links.home === '/it/' ? 'en-GB' : 'it-IT'}" aria-label="${DATA.links.home === '/it/' ? 'Passa alla versione inglese' : 'Switch to the Italian version'}"><span aria-hidden="true">🌐</span>${DATA.links.home === '/it/' ? 'English' : 'Italiano'}</a>
      </nav>
      <a class="mobile-language-switch" href="${DATA.links.home === '/it/' ? '/' : '/it/'}" lang="${DATA.links.home === '/it/' ? 'en' : 'it'}" hreflang="${DATA.links.home === '/it/' ? 'en-GB' : 'it-IT'}" aria-label="${DATA.links.home === '/it/' ? 'Passa alla versione inglese' : 'Switch to the Italian version'}"><span aria-hidden="true">🌐</span>${DATA.links.home === '/it/' ? 'English' : 'Italiano'}</a>
      <details class="nav-dropdown mobile-menu">
        <summary aria-label="Open navigation menu"><span>Menu</span></summary>
        <div class="nav-menu-panel mobile-menu-panel">${mobileMenuContent()}</div>
      </details>
    </header>

    <section class="hero">
      <div class="hero-intro">
        <span class="eyebrow">Independent London guide · 12 free tools</span>
        <h1>The city beyond<br><em>the obvious.</em></h1>
        <p>Find unusual places and things to do in London, make smarter journeys and see what the city feels like before you set out.</p>
        <div class="hero-actions"><button class="button primary" type="button" data-scroll-target="tools">Explore the tools</button><a class="text-link" href="${DATA.links.guideLanding}" data-track="guide:hero">Find unusual things to do →</a></div>
      </div>
      <figure class="map-window"><img src="/assets/london-map.jpg" alt="Map of London showing places included in London Advanced"><figcaption><b>1,100+</b> places beyond the standard lists</figcaption></figure>
    </section>

    <section class="calendar-promo" aria-labelledby="calendar-promo-title">
      <div class="calendar-promo-image"><img src="/assets/calendars/calendar-overview.jpg" alt="Overview of the London Advanced 2027 wall calendar" width="1384" height="1096"></div>
      <div class="calendar-promo-copy">
        <span class="eyebrow">New · London photography for 2027</span>
        <h2 id="calendar-promo-title">Keep a year of London in view.</h2>
        <p>Two photo calendars, one for the wall and one for the desk, made from original photographs taken across the city. Available for delivery to UK addresses only.</p>
        <a class="button calendar-promo-button" href="/calendars/" data-track="calendar:homepage">Explore the 2027 calendars <span aria-hidden="true">→</span></a>
      </div>
    </section>

    <section class="photo-promo" aria-labelledby="photo-promo-title">
      <div class="photo-promo-copy">
        <span class="eyebrow">New · the photographs beyond the calendar</span>
        <h2 id="photo-promo-title">Twelve London photographs, yours to print.</h2>
        <p>Buy a favourite image for £4.99 or get the complete high-resolution collection for £24.99. Each photograph comes in a clean edition and an artist-signed edition for personal printing and display.</p>
        <div class="photo-promo-actions"><a class="button photo-promo-button" href="/photos/" data-track="photos:homepage">Explore the photography collection <span aria-hidden="true">→</span></a><a href="https://payhip.com/b/RLU0q" target="_blank" rel="noopener noreferrer" data-track="photos:homepage-bundle">Get all 12 photographs <span aria-hidden="true">↗</span></a></div>
      </div>
      <div class="photo-promo-image"><img src="/assets/calendars/calendar-january.jpg" alt="Barbican photograph from the London Advanced collection" width="1075" height="796" loading="lazy"></div>
    </section>

    <section id="tools" class="tools section-wrap">
      <div class="section-heading tool-heading"><div><span>01 / Practical London</span><h2>Choose what you need now.</h2></div><p>Twelve focused tools. No account, no app download and no generic recommendations.</p></div>
      <div class="app-grid">${appCards()}</div>
    </section>

    <aside class="home-support section-wrap" aria-labelledby="home-support-title">
      <div class="home-support-copy">
        <span class="eyebrow">Support independent London exploration</span>
        <h2 id="home-support-title">Found something useful? Help keep London Advanced independent.</h2>
        <p>The tools and field notes remain free. A flat white helps cover hosting, mapping, data services and the time spent researching and keeping everything current.</p>
      </div>
      <a class="button dark" href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Buy me a flat white <span aria-hidden="true">↗</span></a>
    </aside>

    ${eventsSection()}

    <section id="guide" class="guide-split section-wrap">
      <div class="guide-cover-wrap"><img src="/assets/guide-cover.jpg" alt="Cover of The Other London guide"><span>124 pages</span></div>
      <div class="guide-copy"><span class="eyebrow">The Other London</span><h2>110 unusual things to do and places to see across London.</h2><p>Handpicked walks, small museums, overlooked buildings, oddities, gardens, markets and viewpoints—with practical details, original photography and map links.</p><div class="hero-actions"><a class="button dark" href="${DATA.links.guideLanding}" data-track="guide:explore">Explore 110 unusual London places</a><a class="text-link" href="${DATA.links.guide}" target="_blank" rel="noopener" data-track="guide:buy">Buy the full guide →</a></div></div>
    </section>

    <section id="journal" class="journal section-wrap">
      <div class="section-heading horizontal"><div><span>03 / Field notes</span><h2>Three places to start.</h2></div><p>Unusual corners, quiet routes and overlooked details selected from The Other London.</p></div>
      <div class="story-grid">${storyCards()}</div>
    </section>

    <section id="newsletter" class="newsletter-section section-wrap">
      <div class="newsletter-copy">
        <span class="eyebrow">04 / The London letter</span>
        <h2>Useful London, only when it’s worth sending.</h2>
        <p>There is no weekly quota. I send an occasional, carefully edited note when I have genuinely useful places, routes or events to share—never more than two or three times in a month.</p>
        <div class="newsletter-promises" aria-label="Newsletter promise">
          <p><strong>No spam</strong><span>No filler and no inbox-filling schedule.</span></p>
          <p><strong>Properly curated</strong><span>Selected, checked and written by Paolo.</span></p>
          <p><strong>Useful by design</strong><span>Places, routes and events worth acting on.</span></p>
        </div>
      </div>
      <form class="newsletter-form" action="/api/subscribe" method="POST" data-newsletter-form>
        <input type="hidden" name="started_at" value="">
        <input type="hidden" name="source" value="homepage">
        <label class="contact-honeypot" aria-hidden="true">Leave this field empty<input type="text" name="_honey" tabindex="-1" autocomplete="off"></label>
        <label>Email address<input type="email" name="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com" required></label>
        <button class="button dark" type="submit">Join the newsletter</button>
        <p class="newsletter-consent">By subscribing, you agree to receive occasional emails from London Advanced. No spam. Unsubscribe at any time. <a href="/privacy/">Privacy notice</a>.</p>
        <p class="newsletter-error" data-newsletter-error hidden role="alert">Subscription is temporarily unavailable. Please try again.</p>
      </form>
    </section>

    <section id="contact" class="contact-section section-wrap">
      <div class="contact-intro">
        <span class="eyebrow">05 / Get in touch</span>
        <h2>Seen something worth sharing?</h2>
        <p>Send a question, correction or London suggestion. I read every genuine message.</p>
      </div>
      <form class="contact-form" action="/api/contact" method="POST" data-contact-form>
        <input type="hidden" name="started_at" value="">
        <label class="contact-honeypot" aria-hidden="true">Leave this field empty<input type="text" name="_honey" tabindex="-1" autocomplete="off"></label>
        <div class="contact-fields">
          <label>Name<input type="text" name="name" autocomplete="name" minlength="2" maxlength="100" required></label>
          <label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
        </div>
        <label>Message<textarea name="message" rows="6" minlength="10" maxlength="5000" required></textarea></label>
        <div class="contact-submit">
          <button class="button dark" type="submit">Send message</button>
          <p>Protected by invisible spam checks. No CAPTCHA. <a href="/privacy/">Privacy notice</a>.</p>
        </div>
        <p class="contact-error" data-contact-error hidden role="alert">The message could not be sent. Please check the form and try again.</p>
      </form>
    </section>

    <section class="community-band"><p>London is better when knowledge is shared.</p>${socialLinks()}</section>

    <footer id="community">
      <div><strong>London Advanced</strong><span>Independent tools and field notes for a less obvious London.</span></div>
      <div class="footer-meta"><a href="/events/">This week</a><a href="/newsletter/">Newsletter</a><a href="/about/">About</a><a href="/methodology/">Methodology</a><a href="/privacy/">Privacy</a><a href="/copyright/">Copyright &amp; use</a><a href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Buy me a flat white</a><a href="#contact">Contact me</a><small>© ${new Date().getFullYear()} Paolo Pastorino. All rights reserved.</small></div>
    </footer>
  </main>`;
  bindSectionScrolling();
  bindDropdownMenus();
  bindTracking();
  bindContactForm();
  showContactStatus();
  loadEvents();
}

function bindContactForm() {
  const form = document.querySelector("[data-contact-form]");
  if (!form) return;
  const startedAt = form?.querySelector('[name="started_at"]');
  if (startedAt) startedAt.value = String(Date.now());

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submitButton = form.querySelector('[type="submit"]');
    const errorMessage = form.querySelector("[data-contact-error]");
    const originalLabel = submitButton?.textContent;

    if (errorMessage) errorMessage.hidden = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Sending…";
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.code || "delivery_failed");
      window.location.assign("/thank-you/");
    } catch (error) {
      if (errorMessage) {
        errorMessage.textContent = error.message === "please_wait"
          ? "Please wait a minute before sending another message."
          : "The message could not be sent. Your text has been kept, so you can try again.";
        errorMessage.hidden = false;
      }
      if (startedAt) startedAt.value = String(Date.now());
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    }
  });
}

function showContactStatus() {
  if (new URLSearchParams(window.location.search).get("contact") !== "error") return;
  const message = document.querySelector("[data-contact-error]");
  if (message) message.hidden = false;
}

function bindNewsletterForms() {
  document.querySelectorAll("[data-newsletter-form]").forEach(form => {
    const startedAt = form.querySelector('[name="started_at"]');
    if (startedAt) startedAt.value = String(Date.now());

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const submitButton = form.querySelector('[type="submit"]');
      const errorMessage = form.querySelector("[data-newsletter-error]");
      const originalLabel = submitButton?.textContent;

      if (errorMessage) errorMessage.hidden = true;
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Joining…";
      }

      try {
        const response = await fetch(form.action, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: new FormData(form)
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.code || "subscription_failed");
        window.location.assign("/newsletter/thanks/");
      } catch (error) {
        if (errorMessage) {
          errorMessage.textContent = error.message === "please_wait"
            ? "Please wait a minute before trying again."
            : error.message === "invalid_email"
              ? "Enter a valid email address."
              : "Subscription is temporarily unavailable. Please try again.";
          errorMessage.hidden = false;
        }
        if (startedAt) startedAt.value = String(Date.now());
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = originalLabel;
        }
      }
    });
  });
}

function showNewsletterStatus() {
  if (new URLSearchParams(window.location.search).get("subscribe") !== "error") return;
  const message = document.querySelector("[data-newsletter-error]");
  if (message) message.hidden = false;
}

function bindSectionScrolling() {
  document.querySelectorAll("[data-scroll-target]").forEach(button => {
    button.addEventListener("click", () => {
      document.getElementById(button.dataset.scrollTarget)?.scrollIntoView({ behavior: "smooth" });
      button.closest("details")?.removeAttribute("open");
    });
  });
}

function bindDropdownMenus() {
  const menus = [...document.querySelectorAll(".nav-dropdown")];
  if (!menus.length) return;
  menus.forEach(menu => {
    menu.addEventListener("toggle", () => {
      if (menu.open) menus.filter(other => other !== menu).forEach(other => other.removeAttribute("open"));
    });
    menu.querySelectorAll("a").forEach(link => link.addEventListener("click", () => menu.removeAttribute("open")));
  });
  document.addEventListener("click", event => {
    menus.forEach(menu => {
      if (!menu.contains(event.target)) menu.removeAttribute("open");
    });
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") menus.forEach(menu => menu.removeAttribute("open"));
  });
}

function track(label) {
  window.LAAnalytics?.track(label, { content_type: "link" });
}

function bindTracking(root = document) {
  root.querySelectorAll("[data-track]").forEach(link => link.addEventListener("click", () => track(link.dataset.track)));
}

render();
bindNewsletterForms();
showNewsletterStatus();
