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
  pulse: `<div class="signal-chart" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="visual-chip">DAL VIVO</span>`,
  crowd: `<div class="crowd-field" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="visual-chip">ORA +3H</span>`,
  ticket: `<div class="ticket-graphic" aria-hidden="true"><span>ZONE 1–2</span><b>£</b><small>CONTROLLO TARIFFE</small></div>`,
  route: `<svg class="route-map" viewBox="0 0 220 100" aria-hidden="true"><path d="M12 77c28 0 28-49 58-49s26 51 57 51 31-55 78-55"/><circle cx="12" cy="77" r="6"/><circle cx="205" cy="24" r="6"/></svg><span class="route-label route-a">A</span><span class="route-label route-b">B</span>`,
  spark: `<div class="mood-orbit" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="mood-word mood-one">TRANQUILLA</span><span class="mood-word mood-two">CURIOSA</span>`,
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
        <span class="app-action">Apri strumento <b aria-hidden="true">→</b></span>
      </div>
    </a>`).join("");
}

function storyCards() {
  return DATA.stories.map(story => `
    <article class="story-card">
      <span>${story.category}</span>
      <h3>${story.title}</h3>
      <p>${story.text}</p>
      <a href="${DATA.links.guideLanding}" data-track="story:${story.title}">Scoprilo nella guida <b aria-hidden="true">→</b></a>
    </article>`).join("");
}

function socialLinks() {
  return `<div class="social-links">
    <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="social:facebook">Gruppo Facebook ↗</a>
    <a href="${DATA.links.instagram}" target="_blank" rel="noopener" data-track="social:instagram">Instagram ↗</a>
  </div>`;
}

function toolMenuLinks() {
  const appLinks = DATA.apps.map(app => `
    <a href="${app.href}" data-track="app-menu:${app.name}">
      <span>${app.short}</span>
      <strong>${app.name}</strong>
    </a>`).join("");
  return appLinks + "\n    <a href=\"/meteo-dress/\" data-track=\"app-menu:Meteo Dress\">\n      <span>Come vestirsi con il meteo di Londra</span>\n      <strong>Meteo Dress</strong>\n    </a>";
}

function communityMenuLinks() {
  return `
    <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="social:menu-facebook">
      <span>Partecipa alla conversazione</span>
      <strong>Gruppo Facebook ↗</strong>
    </a>
    <a href="${DATA.links.instagram}" target="_blank" rel="noopener" data-track="social:menu-instagram">
      <span>Segui le fotografie</span>
      <strong>Instagram ↗</strong>
    </a>`;
}

function projectMenuLinks() {
  return `<a href="/it/chi-sono/" data-track="project:about">
      <span>La persona e lo scopo</span>
      <strong>Chi sono</strong>
    </a>
    <a href="/it/metodologia/" data-track="project:methodology">
      <span>Fonti, decisioni e limiti</span>
      <strong>Metodologia</strong>
    </a>
    <a href="/it/stampa/" data-track="project:press">
      <span>Informazioni, dati e materiali per i media</span>
      <strong>Stampa &amp; media</strong>
    </a>`;
}

function mobileMenuContent() {
  return `
    <p class="mobile-menu-heading">Strumenti</p>
    ${toolMenuLinks()}
    <p class="mobile-menu-heading">Esplora</p>
    <a href="${DATA.links.guideLanding}" data-track="guide:mobile-menu">
      <span>The Other London</span>
        <strong>Guida</strong>
    </a>
    <details class="mobile-week-menu" data-events-nav>
      <summary><span>Selezione del weekend</span><strong>Questa settimana</strong></summary>
      <div>
        <a href="#eventi" data-track="events:mobile-highlights" hidden>
          <span>Tre proposte in evidenza</span>
          <strong>Highlights</strong>
        </a>
        <a href="/it/eventi/" data-track="events:mobile-all">
          <span>La selezione completa</span>
          <strong>Tutti gli eventi</strong>
        </a>
      </div>
    </details>
    <button class="mobile-section-link" type="button" data-scroll-target="journal">
      <span>Luoghi e idee</span>
      <strong>Journal</strong>
    </button>
    <a href="/it/#newsletter" data-track="newsletter:mobile-menu">
      <span>Londra utile, ogni tanto</span>
      <strong>Newsletter</strong>
    </a>
    <a href="#contatti">
      <span>Domande e suggerimenti</span>
      <strong>Contatti</strong>
    </a>
    <p class="mobile-menu-heading">Il Progetto</p>
    ${projectMenuLinks()}
    <p class="mobile-menu-heading">Social</p>
    ${communityMenuLinks()}`;
}

function eventsSection() {
  return `
    <section id="eventi" class="events-section section-wrap" hidden>
      <div class="section-heading horizontal events-heading">
        <div><span>02 / Selezione bisettimanale</span><h2>QUESTA SETTIMANA,<br><em>OLTRE L’OVVIO</em></h2></div>
        <p>Tre eventi gratuiti o dal valore insolito, scelti per accessibilità, carattere locale e una storia che merita di essere seguita.</p>
      </div>
      <div class="events-grid" data-events-feed aria-live="polite"></div>
      <div class="events-footer">
        <span data-events-updated>Aggiornato domenica e giovedì</span>
        <div class="events-footer-links">
          <a class="events-all-link" href="/it/eventi/" data-events-all data-track="events:all">Vedi la selezione completa <span aria-hidden="true">→</span></a>
          <a href="${DATA.links.facebook}" target="_blank" rel="noopener" data-track="events:facebook">Parlane nel gruppo Facebook →</a>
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
  const date = new Intl.DateTimeFormat("it-IT", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London"
  });
  const time = new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/London"
  });
  const dayKey = value => new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/London"
  }).format(value);
  if (dayKey(start) === dayKey(end)) return `${date.format(start)} · ${time.format(start)}–${time.format(end)}`;
  return `${date.format(start)} – ${date.format(end)}`;
}

function bookingLabel(booking) {
  if (booking.required) return "Prenotazione obbligatoria";
  if (booking.status === "recommended") return "Prenotazione consigliata";
  return "Ingresso libero";
}

function renderEventCard(event, index) {
  const officialUrl = safeHttpsUrl(event.official_url);
  if (!officialUrl) return "";
  const bookingUrl = safeHttpsUrl(event.booking?.url);
  const affiliateUrl = safeTicketmasterAffiliateUrl(event.booking?.affiliate_url);
  const actionUrl = affiliateUrl || bookingUrl || officialUrl;
  const actionLabel = affiliateUrl ? "Pubblicità · Prenota su Ticketmaster" : "Controlla i dettagli";
  const actionRel = affiliateUrl ? "sponsored noopener noreferrer" : "noopener noreferrer";
  const affiliateNote = affiliateUrl
    ? '<p class="affiliate-note">Potremmo ricevere una commissione senza costi aggiuntivi per te.</p>'
    : "";
  return `
    <article class="event-card">
      <div class="event-card-top">
        <span class="event-index">${String(index + 1).padStart(2, "0")}</span>
        <span class="event-price">${escapeHtml(event.price.display.replace(/^Free\b/i, "Gratis").replace(/\bpumpkin\b/gi, "zucca").replace(/\bper person\b/gi, "a persona"))}</span>
      </div>
      <p class="event-date">${escapeHtml(formatEventDate(event))}</p>
      <h3>${escapeHtml(event.title_it)}</h3>
      <p class="event-summary">${escapeHtml(event.summary_it)}</p>
      <dl class="event-details">
        <div><dt>Dove</dt><dd>${escapeHtml(event.venue.name)}, ${escapeHtml(event.venue.borough)}</dd></div>
        <div><dt>Accesso</dt><dd>${escapeHtml(bookingLabel(event.booking))}</dd></div>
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
  const section = document.querySelector("#eventi");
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
    section.querySelector("[data-events-updated]").textContent = `Ultimo aggiornamento ${new Intl.DateTimeFormat("it-IT", {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London"
    }).format(updated)} · ora di Londra`;
    const allLink = section.querySelector("[data-events-all]");
    const activeCount = data.events.filter(event =>
      event.publication_status === "approved" &&
      Date.parse(event.publish_at) <= previewTime.getTime() &&
      Date.parse(event.expire_at) > previewTime.getTime()
    ).length;
    allLink.innerHTML = `Vedi tutte le ${activeCount} proposte del weekend${activeCount === 1 ? "" : "s"} <span aria-hidden="true">→</span>`;
    if (demoRequested && (localPreview || cloudflarePreview)) allLink.href = "/it/eventi/?events-demo=1";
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
      <a class="wordmark" href="#top" aria-label="Homepage London Advanced — torna all’inizio">
        <svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="15.5"/>
          <path class="brand-needle" d="m23.7 10.3-3.2 10.2-10.2 3.2 3.2-10.2 10.2-3.2Z"/>
          <circle class="brand-centre" cx="18" cy="18" r="2.2"/>
        </svg>
        <span class="brand-name">London Advanced</span>
      </a>
      <nav class="desktop-nav" aria-label="Navigazione principale">
        <details class="nav-dropdown tools-menu">
          <summary>Strumenti</summary>
          <div class="nav-menu-panel tools-menu-panel">${toolMenuLinks()}</div>
        </details>
        <a href="${DATA.links.guideLanding}" data-track="guide:menu">Guida</a>
        <details class="nav-dropdown week-menu" data-events-nav>
          <summary>Questa settimana</summary>
          <div class="nav-menu-panel week-menu-panel">
            <a href="#eventi" data-track="events:menu-highlights" hidden>
              <span>Tre proposte in evidenza</span>
              <strong>Highlights</strong>
            </a>
            <a href="/it/eventi/" data-track="events:menu-all">
              <span>La selezione completa</span>
              <strong>Tutti gli eventi</strong>
            </a>
          </div>
        </details>
        <button class="nav-section-button" type="button" data-scroll-target="journal">Journal</button>
        <a class="newsletter-nav" href="/it/#newsletter" data-track="newsletter:menu">Newsletter</a>
        <a class="contact-nav" href="#contatti">Contact</a>
        <details class="nav-dropdown project-menu">
          <summary>Il Progetto</summary>
          <div class="nav-menu-panel project-menu-panel">${projectMenuLinks()}</div>
        </details>
        <details class="nav-dropdown community-menu">
          <summary>Social</summary>
          <div class="nav-menu-panel community-menu-panel">${communityMenuLinks()}</div>
        </details>
        <a class="language-switch" href="${DATA.links.home === '/it/' ? '/' : '/it/'}" lang="${DATA.links.home === '/it/' ? 'en' : 'it'}" hreflang="${DATA.links.home === '/it/' ? 'en-GB' : 'it-IT'}" aria-label="${DATA.links.home === '/it/' ? 'Passa alla versione inglese' : 'Switch to the Italian version'}"><span aria-hidden="true">🌐</span>${DATA.links.home === '/it/' ? 'English' : 'Italiano'}</a>
      </nav>
      <a class="mobile-language-switch" href="${DATA.links.home === '/it/' ? '/' : '/it/'}" lang="${DATA.links.home === '/it/' ? 'en' : 'it'}" hreflang="${DATA.links.home === '/it/' ? 'en-GB' : 'it-IT'}" aria-label="${DATA.links.home === '/it/' ? 'Passa alla versione inglese' : 'Switch to the Italian version'}"><span aria-hidden="true">🌐</span>${DATA.links.home === '/it/' ? 'English' : 'Italiano'}</a>
      <details class="nav-dropdown mobile-menu">
        <summary aria-label="Apri il menu di navigazione"><span>Menu</span></summary>
        <div class="nav-menu-panel mobile-menu-panel">${mobileMenuContent()}</div>
      </details>
    </header>

    <section class="hero">
      <div class="hero-intro">
        <span class="eyebrow">Guida indipendente di Londra · 13 strumenti gratuiti</span>
        <h1>La città oltre<br><em>l’ovvio.</em></h1>
        <p>Trova luoghi insoliti, organizza spostamenti più intelligenti e scopri l’atmosfera di Londra prima di partire.</p>
        <div class="hero-actions"><button class="button primary" type="button" data-scroll-target="tools">Esplora gli strumenti</button><a class="text-link" href="${DATA.links.guideLanding}" data-track="guide:hero">Scopri la guida →</a></div>
      </div>
      <figure class="map-window"><img src="/assets/london-map.jpg" alt="Mappa di Londra con i luoghi inclusi in London Advanced"><figcaption><b>1,100+</b> luoghi oltre le solite liste</figcaption></figure>
    </section>

    <section class="photo-promo" aria-labelledby="photo-promo-title">
      <div class="photo-promo-copy">
        <span class="eyebrow">Novità · le fotografie oltre il calendario</span>
        <h2 id="photo-promo-title">Dodici fotografie di Londra, da stampare come vuoi.</h2>
        <p>Acquista la tua immagine preferita a £4,99 oppure l’intera collezione ad alta risoluzione a £24,99. Ogni fotografia è inclusa in versione pulita e firmata dall’autore, per la stampa e l’esposizione a uso personale.</p>
        <div class="photo-promo-actions"><a class="button photo-promo-button" href="/it/fotografie/" data-track="photos:homepage">Scopri la collezione fotografica <span aria-hidden="true">→</span></a><a href="https://payhip.com/b/RLU0q" target="_blank" rel="noopener noreferrer" data-track="photos:homepage-bundle">Acquista tutte le 12 fotografie <span aria-hidden="true">↗</span></a></div>
      </div>
      <div class="photo-promo-image"><img src="/assets/calendars/calendar-january.jpg" alt="Fotografia del Barbican dalla collezione London Advanced" width="1075" height="796" loading="lazy"></div>
    </section>

    <section class="meteo-dress-banner section-wrap" aria-labelledby="meteo-dress-title">
      <div class="meteo-dress-copy">
        <span class="eyebrow">Nuovo strumento · Meteo in tempo reale</span>
        <h2 id="meteo-dress-title">Vestirsi per Londra, senza indovinare.</h2>
        <p>Meteo Dress combina le previsioni ufficiali Met Office con il tuo stile, la sensibilità al freddo e il tempo che passerai all’aperto.</p>
        <a class="button dark" href="/meteo-dress/" data-track="meteo-dress:home-banner">Prepara il tuo outfit <span aria-hidden="true">→</span></a>
      </div>
      <div class="meteo-dress-weather" aria-hidden="true">
        <span>MET OFFICE</span>
        <strong>Pioggia o sole?</strong>
        <small>Il consiglio cambia con il tempo.</small>
        <div><b>°C</b><b>☂</b><b>↗</b></div>
      </div>
    </section>

    <section id="tools" class="tools section-wrap">
      <div class="section-heading tool-heading"><div><span>01 / Londra pratica</span><h2>Scegli ciò che ti serve adesso.</h2></div><p>Tredici strumenti mirati. Nessun account, nessuna app da scaricare e nessun consiglio generico.</p></div>
      <div class="app-grid">${appCards()}</div>
    </section>

    <aside class="home-support section-wrap" aria-labelledby="home-support-title">
      <div class="home-support-copy">
        <span class="eyebrow">Sostieni l’esplorazione indipendente di Londra</span>
        <h2 id="home-support-title">Hai trovato qualcosa di utile? Aiuta London Advanced a restare indipendente.</h2>
        <p>Gli strumenti e gli articoli restano gratuiti. Un flat white aiuta a coprire hosting, mappe, servizi dati e il tempo dedicato alla ricerca e agli aggiornamenti.</p>
      </div>
      <a class="button dark" href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Offrimi un flat white <span aria-hidden="true">↗</span></a>
    </aside>

    ${eventsSection()}

    <section id="guide" class="guide-split section-wrap">
      <div class="guide-cover-wrap"><img src="/assets/guide-cover.jpg" alt="Copertina della guida The Other London"><span>124 pagine</span></div>
      <div class="guide-copy"><span class="eyebrow">The Other London</span><h2>Una guida sul campo per chi preferisce guardare due volte.</h2><p>Luoghi selezionati, dettagli pratici, fotografie originali e mappe per trovare la Londra che le guide standard trascurano.</p><div class="hero-actions"><a class="button dark" href="${DATA.links.guideLanding}" data-track="guide:explore">Esplora la guida</a><a class="text-link" href="${DATA.links.guide}" target="_blank" rel="noopener" data-track="guide:buy">Acquista la guida completa →</a></div></div>
    </section>

    <section id="journal" class="journal section-wrap">
      <div class="section-heading horizontal"><div><span>03 / Appunti sul campo</span><h2>Tre luoghi da cui iniziare.</h2></div><p>Angoli insoliti, percorsi tranquilli e dettagli trascurati scelti da The Other London.</p></div>
      <div class="story-grid">${storyCards()}</div>
    </section>

    <section id="newsletter" class="newsletter-section section-wrap">
      <div class="newsletter-copy">
        <span class="eyebrow">04 / La lettera da Londra</span>
        <h2>Londra utile, solo quando vale la pena scrivere.</h2>
        <p>Non esiste una quota settimanale. Invio una nota occasionale e curata quando ho luoghi, percorsi o eventi davvero utili da condividere: mai più di due o tre volte al mese.</p>
        <div class="newsletter-promises" aria-label="Promessa della newsletter">
          <p><strong>Niente spam</strong><span>Niente riempitivi e nessun calendario che intasa la posta.</span></p>
          <p><strong>Curata davvero</strong><span>Selezionata, verificata e scritta da Paolo.</span></p>
          <p><strong>Utile per scelta</strong><span>Luoghi, percorsi ed eventi che meritano un’azione.</span></p>
        </div>
      </div>
      <form class="newsletter-form" action="/api/subscribe" method="POST" data-newsletter-form>
        <input type="hidden" name="started_at" value="">
        <input type="hidden" name="source" value="homepage">
        <label class="contact-honeypot" aria-hidden="true">Leave this field empty<input type="text" name="_honey" tabindex="-1" autocomplete="off"></label>
        <label>Indirizzo email<input type="email" name="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com" required></label>
        <button class="button dark" type="submit">Iscriviti alla newsletter</button>
        <p class="newsletter-consent">Iscrivendoti accetti di ricevere email occasionali da London Advanced. Niente spam. Puoi cancellarti in qualsiasi momento. <a href="/it/privacy/">Informativa sulla privacy</a>.</p>
        <p class="newsletter-error" data-newsletter-error hidden role="alert">L’iscrizione non è momentaneamente disponibile. Riprova tra poco.</p>
      </form>
    </section>

    <section id="contatti" class="contact-section section-wrap">
      <div class="contact-intro">
        <span class="eyebrow">05 / Contatti</span>
        <h2>Hai visto qualcosa che vale la pena condividere?</h2>
        <p>Invia una domanda, una correzione o un suggerimento su Londra. Leggo ogni messaggio autentico.</p>
      </div>
      <form class="contact-form" action="/api/contact" method="POST" data-contact-form>
        <input type="hidden" name="started_at" value="">
        <label class="contact-honeypot" aria-hidden="true">Leave this field empty<input type="text" name="_honey" tabindex="-1" autocomplete="off"></label>
        <div class="contact-fields">
          <label>Nome<input type="text" name="name" autocomplete="name" minlength="2" maxlength="100" required></label>
          <label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
        </div>
        <label>Messaggio<textarea name="message" rows="6" minlength="10" maxlength="5000" required></textarea></label>
        <div class="contact-submit">
          <button class="button dark" type="submit">Invia messaggio</button>
          <p>Protetto da controlli antispam invisibili. Nessun CAPTCHA. <a href="/it/privacy/">Informativa sulla privacy</a>.</p>
        </div>
        <p class="contact-error" data-contact-error hidden role="alert">Non è stato possibile inviare il messaggio. Controlla il modulo e riprova.</p>
      </form>
    </section>

    <section class="community-band"><p>Londra è migliore quando la conoscenza viene condivisa.</p>${socialLinks()}</section>

    <footer id="community">
      <div><strong>London Advanced</strong><span>Strumenti indipendenti e appunti sul campo per una Londra meno ovvia.</span></div>
      <div class="footer-meta"><a href="/it/eventi/">Questa settimana</a><a href="/it/#newsletter">Newsletter</a><a href="/it/chi-sono/">Chi sono</a><a href="/it/metodologia/">Metodologia</a><a href="/it/privacy/">Privacy</a><a href="/it/copyright/">Copyright e uso</a><a href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Offrimi un flat white</a><a href="#contatti">Contatti</a><small>© ${new Date().getFullYear()} Paolo Pastorino. Tutti i diritti riservati.</small></div>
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
          ? "Attendi un minuto prima di inviare un altro messaggio."
          : "Non è stato possibile inviare il messaggio. Il testo è stato conservato: puoi riprovare.";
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
        window.location.assign("/it/#newsletterthanks/");
      } catch (error) {
        if (errorMessage) {
          errorMessage.textContent = error.message === "please_wait"
            ? "Attendi un minuto prima di riprovare."
            : error.message === "invalid_email"
              ? "Inserisci un indirizzo email valido."
              : "L’iscrizione non è momentaneamente disponibile. Riprova tra poco.";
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
