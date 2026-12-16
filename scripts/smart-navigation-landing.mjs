const copy = {
  en: {
    title: "Smart Navigation",
    tagline: "Make the journey part of the visit",
    description: "Find worthwhile detours between where you are and where you are going.",
    about: "About"
  },
  it: {
    title: "Navigazione intelligente",
    tagline: "Trasforma il tragitto in una scoperta",
    description: "Trova deviazioni interessanti tra il punto di partenza e la destinazione.",
    about: "Info"
  }
};

// The embedded application intentionally hides its own masthead.
// Keep a visible, independent introduction in the portal on every rebuild.
export function renderSmartNavigationLanding(html, locale, dialogId) {
  const t = copy[locale];
  const stage = /<main class="tool-stage">[\s\S]*?(<div class="frame-status"[\s\S]*?<\/iframe>)[\s\S]*?<\/main>/;
  if (!stage.test(html) || !dialogId) throw new Error(`Missing ${locale} Smart Navigation frame or About dialog`);
  return html.replace(stage, (_, frame) => `<main class="tool-stage">
      <header class="smart-navigation-intro">
        <div class="smart-navigation-title">
          <span>${t.tagline}</span>
          <h1>${t.title}</h1>
          <p>${t.description}</p>
        </div>
        <button class="about-trigger" type="button" aria-haspopup="dialog" aria-controls="${dialogId}">${t.about}</button>
      </header>
      <div class="smart-navigation-frame">${frame}</div>
    </main>`);
}
