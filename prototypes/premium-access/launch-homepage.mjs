const site = "https://www.londonadvanced.com";
const feature = (image, category, title, path, call) => `<article class="la-feature">
  <a href="${site}${path}"><img src="/premium-access/home-${image}.webp" alt="" width="720" height="500" loading="lazy">
    <div><small>${category}</small><h3>${title}</h3><span>${call}</span></div></a></article>`;

export function launchHomepage({restricted, free}) {
  const names = {"home/london-dashboard":"London Dashboard", "day-trips":"Day Trips from London"};
  const cards = (tools, label) => Object.entries(tools).map(([route,name]) =>
    `<li><a href="/${route}/"><strong>${names[route] || name}</strong><small>${label}</small></a></li>`).join("");
  const publicNav = [["This Week","/events/"],["Journal","/journal/"],["Itineraries","/itineraries/"],["Guide","/the-other-london/"]];
  const navLinks = publicNav.map(([label,path]) => `<a href="${site}${path}">${label}</a>`).join("");
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>London Advanced · Unusual places, tools and local guides</title>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/premium-access/homepage.css">
<script src="/premium-access/billing-signout.js" defer></script></head>
<body class="la-home"><a class="la-skip" href="#main">Skip to content</a>
<header class="la-header"><div class="la-wrap la-nav">
  <a class="la-brand" href="/"><img src="/assets/london-advanced-logo.svg" alt="" width="34" height="34">London Advanced</a>
  <nav class="la-wide" aria-label="Main navigation"><a href="/tools/">Tools</a>${navLinks}</nav>
  <div class="la-utility"><a class="la-wide" href="${site}/search/">Search</a><a class="la-wide" href="${site}/it/" lang="it">IT</a>
    <a class="la-premium-link" href="/membership/">Premium</a><a class="la-login" data-la-account href="/account/">Log in</a>
    <details class="la-mobile"><summary>Menu</summary><nav aria-label="Mobile navigation"><a href="/tools/">Tools</a>${navLinks}
    <a href="${site}/search/">Search</a><a href="${site}/it/" lang="it">Italiano</a></nav></details></div>
</div></header>
<p class="la-sandbox">Private test site. Use Stripe test cards only. No money is charged.</p>
<main class="la-wrap" id="main">
<section class="la-hero">
  <div><small>An independent London guide</small><h1>The city beyond<br><em>the obvious.</em></h1>
    <p>Find unusual places, plan a better journey and discover what’s on this week.</p>
    <div class="la-actions"><a class="la-button" href="#explore">Explore the tools</a><a class="la-under" href="${site}/events/">See what’s on</a></div></div>
  <figure><img src="/premium-access/explorer-bookshop.webp" alt="The Word on the Water book barge" width="1200" height="801">
    <figcaption>Word on the Water, Regent’s Canal · Paolo Pastorino</figcaption></figure>
</section>
<section id="explore" class="la-tools" aria-labelledby="la-tools-heading">
  <h2 id="la-tools-heading">What are you planning?</h2>
  <div class="la-tool-groups">
    <section class="la-tool-group" aria-labelledby="la-free-heading">
      <h3 id="la-free-heading">Always free</h3><p>Use all features without an account or membership.</p>
      <ul class="la-cards">${cards(free,"Free")}</ul>
    </section>
    <section class="la-tool-group la-tool-group-premium" aria-labelledby="la-restricted-heading">
      <h3 id="la-restricted-heading">Free to try · Full access with Premium</h3><p>Try a limited preview. A Premium pass unlocks all features in these six tools.</p>
      <ul class="la-cards">${cards(restricted,"Free preview")}</ul>
    </section>
  </div>
</section>
<section class="la-premium"><div><small>London Advanced Premium</small><h2>Get full access to six tools</h2>
  <p>See full results and get access to the private members’ Facebook group.</p></div>
  <div><div class="la-prices"><span><strong>£9.99</strong>Explorer Pass · 30 days</span><span><strong>£39.99</strong>Explorer Annual · 12 months</span></div>
    <p>One payment. No automatic renewal.</p></div><a class="la-button" href="/membership/">Compare passes</a>
</section>
<section class="la-editorial"><h2>More ways to explore</h2><p>Weekly picks, Journal and published itineraries are free to read.</p>
  <div class="la-features">
  ${feature("map","This Week","Find something worth going out for","/events/","See what’s on")}
  ${feature("journal","The Journal","Inside Crossness Pumping Station","/journal/crossness-pumping-station/","Read the story")}
  ${feature("walk","Itineraries","Find a route for your next free day","/itineraries/","Browse itineraries")}
  </div>
</section>
<footer class="la-other"><a href="${site}/newsletter/">Newsletter</a><a href="${site}/the-other-london/">The Other London guide</a>
<a href="${site}/calendars/">Photo calendars</a><a href="${site}/about/">About</a><a href="${site}/press/">Press</a>
<a href="${site}/privacy/">Privacy</a><a href="${site}/it/" lang="it">Italiano</a></footer></main></body></html>`;
}
