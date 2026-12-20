// Initial release: expose Departure Desk in both home-page Tools menus and the
// Meteo Dress portal menu that mirrors the Italian homepage.
// Keep the public teasers discoverable without suggesting the full tool is available anonymously.
export function addDepartureDeskHomeNavigation(html, relative) {
  const language = relative === "index.html" ? "en" : ["it/index.html", "meteo-dress/index.html"].includes(relative) ? "it" : null;
  if (!language) return html;
  const it = language === "it";
  const route = it ? "/it/strumenti/tabelloni-partenze/" : "/departure-desk/";
  const anchor = it ? "/it/cucine-del-mondo/" : "/world-cuisines/";
  const title = it ? "Tabelloni delle partenze" : "Departure Desk";
  const subtitle = it ? "Treni e metro in tempo reale · account gratuito" : "Live train and Tube boards · free account";
  return html.replace(/<header class="(?:site-nav|portal-nav)">[\s\S]*?<\/header>/, header => {
    if (header.includes(`href="${route}"`)) return header;
    return header.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, link => {
      if (!link.includes(`href="${anchor}"`)) return link;
      if (!link.includes("<strong>")) return `${link}\n          <a href="${route}">${title}</a>`;
      return `${link}\n    <a href="${route}" data-track="app-menu:${title}">\n      <span>${subtitle}</span>\n      <strong>${title}</strong>\n    </a>`;
    });
  });
}
