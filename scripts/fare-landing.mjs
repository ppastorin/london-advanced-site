import { FARE_CONFIG } from "../apps/fare-calculator/fare-config.mjs";
import { calculateFarePlan } from "../apps/fare-calculator/fare-engine.mjs";

const singleFareFinder = "https://tfl.gov.uk/fares/find-fares/single-fare-finder";

const copy = {
  en: {
    title: "London Tube Travel Cost Calculator",
    description: "Estimate your total travel costs in Zones 1–2. Compare Oyster, contactless and 7-Day Travelcards for adults and children over 1–14 days.",
    singleFare: "Checking the fare between two stations?",
    singleFareLink: "Use TfL’s Single Fare Finder.",
    guideLink: "Oyster or contactless for a family visit?",
    guideUrl: "/journal/oyster-vs-contactless-london-family-guide/",
    exampleTitle: "Example: five days in London with two children",
    scenario: "Two adults and two children aged 10 and 13 travel in Zones 1–2 from Monday to Friday. They already have one Oyster card and make enough journeys to reach the daily cap.",
    breakdown: (effective, cash, unused) => `The estimated fare is <strong>${effective}</strong> when each adult pays contactless and the 13-year-old uses the existing Oyster card with the Young Visitor discount. The 10-year-old travels free with a fare-paying adult on eligible services. The group pays ${cash} in total, with ${unused} left on the Oyster card.`,
    sources: ["TfL fare caps and Travelcard prices", "TfL free and discounted travel for children"]
  },
  it: {
    title: "Calcolatore dei costi della metro di Londra",
    description: "Stima quanto spenderai per i trasporti nelle zone 1–2. Confronta Oyster, contactless e Travelcard da 7 giorni per adulti e bambini, per soggiorni da 1 a 14 giorni.",
    singleFare: "Cerchi il prezzo di una corsa tra due stazioni?",
    singleFareLink: "Usa il calcolatore di TfL per le corse singole.",
    guideLink: "Oyster o contactless per una visita in famiglia?",
    guideUrl: "/it/journal/oyster-o-contactless-famiglie-londra/",
    exampleTitle: "Esempio: cinque giorni a Londra con due bambini",
    scenario: "Due adulti e due bambini di 10 e 13 anni si spostano nelle zone 1–2 da lunedì a venerdì. Hanno già una Oyster e fanno abbastanza viaggi da raggiungere il tetto giornaliero.",
    breakdown: (effective, cash, unused) => `Il costo stimato dei viaggi è di <strong>${effective}</strong> se ciascun adulto paga con una carta contactless e il tredicenne usa la Oyster già disponibile con lo sconto Young Visitor. Il bambino di 10 anni viaggia gratis sui servizi che prevedono l’agevolazione, accompagnato da un adulto pagante. La spesa complessiva è di ${cash}, di cui ${unused} restano come credito sulla Oyster.`,
    sources: ["Tetti di spesa e prezzi delle Travelcard secondo TfL", "Agevolazioni TfL per bambini"]
  }
};

export function renderFareLanding(html, locale) {
  const t = copy[locale];
  const { mixed } = calculateFarePlan({ adults: 2, ages: [10, 13], startDate: "2026-12-07", days: 5, oysterOwned: 1 });
  const money = new Intl.NumberFormat(locale === "en" ? "en-GB" : "it-IT", { style: "currency", currency: "GBP" });
  const totals = [mixed.effective, mixed.cash, mixed.unused].map(value => money.format(value));
  const stage = /<main class="tool-stage">[\s\S]*?(<div class="frame-status"[\s\S]*?<\/iframe>)[\s\S]*?<\/main>/;
  if (!stage.test(html)) throw new Error(`Missing ${locale} fare calculator frame`);

  return html.replace(stage, (_, frame) => `<main class="tool-stage">
      <header class="fare-landing-intro">
        <h1>${t.title}</h1>
        <p>${t.description}</p>
        <p>${t.singleFare} <a href="${singleFareFinder}">${t.singleFareLink}</a></p>
      </header>
      <div class="fare-landing-frame">${frame}</div>
      <section class="fare-landing-example" aria-labelledby="fare-landing-example-title">
        <h2 id="fare-landing-example-title">${t.exampleTitle}</h2>
        <p>${t.scenario}</p>
        <p>${t.breakdown(...totals)}</p>
        <ul>
          <li><a href="${FARE_CONFIG.sources.fares}">${t.sources[0]}</a></li>
          <li><a href="${FARE_CONFIG.sources.children}">${t.sources[1]}</a></li>
        </ul>
        <p><a href="${t.guideUrl}">${t.guideLink}</a></p>
      </section>
    </main>`);
}
