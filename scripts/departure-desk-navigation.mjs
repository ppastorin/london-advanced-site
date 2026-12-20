import { copy, routes } from "../departure-desk/copy.mjs";

// Apply the same localized link to every public navigation template. Work per
// menu, rather than per header, so a partially updated desktop/mobile menu is
// repaired independently and already-published entries are not duplicated.
const publicHeader = /<header class="(?:site-nav(?: legal-nav)?|portal-nav|search-header|calendar-nav|wtm-nav|photo-nav)">[\s\S]*?<\/header>/;
const toolPanels = /(<div class="[^"]*\b(?:tools-menu-panel|mobile-menu-panel|portal-tools-panel|portal-mobile-panel)\b[^"]*">)([\s\S]*?)(<\/div>)/g;

export function addDepartureDeskNavigation(html, relative) {
  if (relative.startsWith("studio/")) return html;
  const locale = /<html\b[^>]*\blang="it(?:-|")/i.test(html) ? "it" : "en";
  const it = locale === "it";
  const route = routes[locale];
  const anchor = it ? "/it/cucine-del-mondo/" : "/world-cuisines/";
  const title = copy[locale].title;
  const subtitle = it ? "Treni e metro in tempo reale · account gratuito" : "Live train and Tube boards · free account";
  const current = relative === `${route.slice(1)}index.html` ? ' aria-current="page"' : "";
  const href = `href="${route}"`;
  return html.replace(publicHeader, header => {
    const plain = `<a ${header.includes('class="wtm-nav"') ? 'class="nav-contact" ' : ""}${href} data-departure-desk-nav${current}>${title}</a>`;
    function addToMenu(menu) {
      if (menu.includes(href)) return menu;
      return menu.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, link => {
        if (!link.includes(`href="${anchor}"`)) return link;
        if (!link.includes("<strong>")) return `${link}\n          ${plain}`;
        return `${link}\n    <a ${href} data-track="app-menu:${title}"${current}>\n      <span>${subtitle}</span>\n      <strong>${title}</strong>\n    </a>`;
      });
    }
    if (/\b(?:tools-menu-panel|portal-tools-panel)\b/.test(header)) {
      return header.replace(toolPanels, (_panel, open, content, close) => open + addToMenu(content) + close);
    }
    // The photography storefront has a compact section/language menu instead
    // of a general Tools list. Add the public tool before the language switch.
    if (header.includes('class="photo-nav"')) {
      if (header.includes(href)) return header;
      return header.replace(/<a\b[^>]*\blang="(?:en|it)"[^>]*>/, link => plain + link);
    }
    return addToMenu(header);
  });
}
