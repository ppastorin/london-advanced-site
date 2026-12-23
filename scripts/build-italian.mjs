import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KOFI_URL } from "./site-config.mjs";
import { copy as worldCuisines, routes as worldCuisinesRoutes } from "../world-cuisines/copy.mjs";
import { copy as departureDesk, routes as departureDeskRoutes } from "../departure-desk/copy.mjs";

const root = process.cwd();
const dist = path.join(root, "dist");
const origin = "https://www.londonadvanced.com";

export const routes = {
  "/": "/it/",
  "/about/": "/it/chi-sono/",
  "/methodology/": "/it/metodologia/",
  "/events/": "/it/eventi/",
  "/home/london-dashboard/": "/it/strumenti/dashboard-londra/",
  "/home/escape-the-crowds/": "/it/strumenti/evita-la-folla/",
  "/home/travel-fare-calculator/": "/it/strumenti/calcolatore-tariffe-trasporti/",
  "/home/smart-navigation/": "/it/strumenti/navigazione-intelligente/",
  "/home/london-by-mood/": "/it/strumenti/londra-per-umore/",
  "/loo/": "/it/strumenti/trova-un-bagno/",
  "/charity-shops/": "/it/strumenti/negozi-di-beneficenza/",
  "/bookshops/": "/it/strumenti/librerie/"
};

const tools = [
  {
    id: "london-dashboard", route: routes["/home/london-dashboard/"], enRoute: "/home/london-dashboard/",
    name: "Dashboard di Londra", short: "Londra oggi, in sintesi", icon: "pulse",
    description: "Meteo, trasporti, aeroporti, qualità dell’aria ed eventi in un’unica vista pratica.",
    embedUrl: "https://london-now.ppastorin.workers.dev/?lang=it",
    meta: "Controlla in un’unica schermata meteo, qualità dell’aria, trasporti, aeroporti ed eventi a Londra.",
    headline: "Le informazioni utili prima di uscire.",
    intro: ["La Dashboard di Londra riunisce i segnali che normalmente richiedono diverse app e siti: meteo, qualità dell’aria, rete TfL, treni, collegamenti aeroportuali ed eventi.", "È pensata come punto di partenza, non come sostituto delle fonti ufficiali. Ogni sezione mantiene un collegamento diretto all’operatore o al fornitore dei dati."],
    facts: ["Controllare Londra prima di partire", "Confrontare trasporti e aeroporti", "Vedere meteo e qualità dell’aria", "Trovare eventi prenotabili"],
    steps: [["Scegli il giorno","Usa il selettore per controllare oggi o i prossimi giorni."],["Apri la vista utile","Passa tra situazione attuale, trasporti, voli, eventi e strumenti."],["Personalizza","Scegli gli aeroporti e la stazione ferroviaria che ti interessano."],["Conferma alla fonte","Per decisioni urgenti, apri sempre il collegamento ufficiale indicato."]],
    includes: "Previsioni Met Office, qualità dell’aria LAQN, stato TfL, partenze National Rail, accesso agli aeroporti e risultati Ticketmaster. Alcune risposte sono memorizzate per pochi minuti per mantenere il servizio rapido.",
    limits: "I dati in tempo reale possono arrivare in ritardo o risultare temporaneamente indisponibili. Gli eventi Ticketmaster sono risultati commerciali dinamici e non coincidono con la selezione editoriale di London Advanced.",
    exampleTitle: "Controllare la città prima di una giornata fuori.",
    scenario: "Stai andando a una mostra nel pomeriggio e vuoi capire se conviene cambiare orario o percorso.",
    example: ["Controlla meteo e qualità dell’aria per il momento in cui uscirai.","Verifica eventuali problemi sulla rete TfL e le partenze dalla stazione prescelta.","Se devi raggiungere un aeroporto più tardi, confronta lo stato dei collegamenti.","Apri la fonte ufficiale prima di prendere una decisione sensibile al tempo."],
    outcome: "un briefing rapido che riduce i cambi di programma dell’ultimo minuto, senza nascondere la provenienza dei dati.",
    faqs: [["La dashboard sostituisce TfL o National Rail?","No. Riunisce informazioni utili e rimanda sempre alle fonti ufficiali, che restano autorevoli per il viaggio."],["Con quale frequenza vengono aggiornati i dati?","Dipende dalla fonte. Le informazioni live vengono richieste regolarmente e possono essere memorizzate per pochi minuti."],["Gli eventi sono scelti da London Advanced?","I risultati Ticketmaster nella dashboard sono elenchi dinamici. La selezione editoriale indipendente è pubblicata nella pagina Eventi."]]
  },
  {
    id: "escape-the-crowds", route: routes["/home/escape-the-crowds/"], enRoute: "/home/escape-the-crowds/",
    name: "Evita la folla", short: "Valuta la pressione prima di partire", icon: "crowd",
    description: "Confronta la pressione prevista intorno ai luoghi di Londra adesso e nelle prossime ore.",
    embedUrl: "https://london-advanced-crowd-pressure.ppastorin.workers.dev/?lang=it",
    meta: "Confronta la pressione della folla prevista intorno a oltre 1.450 luoghi di Londra, ora e nelle prossime tre ore.",
    headline: "Confronta luoghi e orari, non cercare una promessa di silenzio.",
    intro: ["Evita la folla stima quanto potrebbe risultare intenso il contesto intorno a un luogo, ora e nelle tre ore successive.", "Non conta le persone dentro un edificio e non garantisce che una destinazione sia tranquilla. Serve soprattutto a confrontare alternative e momenti diversi."],
    facts: ["Scegliere tra luoghi alternativi", "Confrontare ora e le prossime tre ore", "Individuare aree meno sotto pressione", "Controllare se un luogo dovrebbe essere aperto"],
    steps: [["Scegli una categoria","Filtra i luoghi in base al tipo di esperienza che cerchi."],["Leggi la mappa","Usa colori e valori come confronto relativo, non come conteggio preciso."],["Confronta gli orari","Controlla adesso e le tre ore successive per vedere se la pressione cambia."],["Verifica l’accesso","Conferma orari e condizioni sul sito ufficiale della destinazione."]],
    includes: "Il modello combina intensità turistica editoriale, profili storici delle stazioni TfL, condizioni di trasporto disponibili, tipo di luogo, fascia oraria e accessibilità prevista.",
    limits: "È una stima della pressione nell’area circostante, non un dato di affluenza interna né una garanzia di sicurezza, capacità o accessibilità. Le previsioni future dipendono maggiormente dai modelli storici.",
    exampleTitle: "Scegliere tra due musei nel pomeriggio.",
    scenario: "Hai due destinazioni possibili e preferiresti quella inserita nel contesto meno congestionato.",
    example: ["Seleziona la categoria e individua entrambe le destinazioni.","Confronta i valori attuali e quelli delle ore successive.","Osserva anche le stazioni vicine e il contesto del quartiere.","Controlla gli orari ufficiali prima di cambiare programma."],
    outcome: "una scelta comparativa più informata, senza trasformare una previsione in una certezza.",
    faqs: [["Il valore indica quante persone sono presenti?","No. Esprime una pressione relativa stimata nell’area della visita, non un conteggio di persone."],["Perché un luogo piccolo può risultare in una zona molto affollata?","Perché l’esperienza dipende anche dal quartiere, dalle stazioni e dalle condizioni circostanti."],["Posso usarlo per decisioni di sicurezza?","No. Non è un sistema di sicurezza o di gestione della capacità. Per indicazioni operative bisogna usare le fonti ufficiali."]]
  },
  {
    id: "travel-fare-calculator", route: routes["/home/travel-fare-calculator/"], enRoute: "/home/travel-fare-calculator/",
    name: "Calcolatore tariffe", short: "Scegli come pagare", icon: "ticket",
    description: "Confronta i costi di viaggio a Londra per adulti e bambini prima di partire.",
    embedUrl: "/apps/fare-calculator/it/",
    seoTitle: "Costi della metro di Londra | Oyster o contactless",
    meta: "Stima i costi dei trasporti a Londra nelle zone 1–2. Confronta Oyster, contactless e Travelcard per adulti e bambini, da 1 a 14 giorni.",
    headline: "Confronta le opzioni prima di acquistare.",
    intro: ["Le tariffe londinesi sono semplici per un singolo viaggio adulto, ma diventano meno immediate per famiglie, bambini, soggiorni più lunghi e visite che attraversano il periodo di calcolo settimanale da lunedì a domenica.", "Il calcolatore confronta le principali opzioni usando i dati del gruppo e del soggiorno. Nessun dato del visitatore viene conservato."],
    facts: ["Famiglie con bambini", "Soggiorni di più giorni", "Confronto Oyster e contactless", "Capire l’esborso iniziale"],
    steps: [["Descrivi il gruppo","Inserisci adulti e bambini, comprese le età perché le regole cambiano."],["Aggiungi le date","Indica il primo giorno e la durata per considerare i massimali settimanali."],["Indica le carte esistenti","Segnala le Oyster già disponibili per evitare costi non necessari."],["Confronta i totali","Valuta costo stimato, contanti necessari e possibile credito Oyster residuo."]],
    includes: "Il confronto include massimali giornalieri e settimanali contactless, Oyster pay as you go, Travelcard da 7 giorni, viaggio gratuito per gli under 11 idonei e sconto Young Visitor 11–15.",
    limits: "Non è un servizio TfL di vendita o biglietteria e non copre ogni agevolazione o schema di viaggio. L’ambito principale sono le Zone 1–2; aeroporti e zone più esterne vanno verificati separatamente.",
    exampleTitle: "Confrontare i trasporti per una visita in famiglia.",
    scenario: "Due adulti visitano Londra per cinque giorni con bambini di 10 e 13 anni e possiedono già una Oyster standard.",
    example: ["Inserisci adulti ed età dei bambini per distinguere le regole applicabili.","Aggiungi giorno di arrivo e durata: il massimale settimanale segue lunedì–domenica.","Registra la Oyster già posseduta per non aggiungerne inutilmente il costo.","Confronta tariffa stimata, esborso iniziale e credito che potrebbe rimanere inutilizzato."],
    outcome: "una strategia di pagamento adatta al gruppo, da confermare con TfL prima dell’acquisto.",
    faqs: [["Consiglia sempre il contactless?","No. Confronta le opzioni supportate; la soluzione più pratica può cambiare per famiglie e soggiorni che attraversano la domenica."],["Come vengono considerati i bambini?","Tiene conto del viaggio gratuito under 11 e dello sconto Young Visitor 11–15 quando applicabili. L’idoneità va confermata con TfL."],["Vale anche fuori dalle Zone 1–2?","È progettato soprattutto per i viaggi tipici dei visitatori nelle Zone 1–2. Aeroporti e zone più esterne possono cambiare il risultato."]]
  },
  {
    id: "smart-navigation", route: routes["/home/smart-navigation/"], enRoute: "/home/smart-navigation/",
    name: "Navigazione intelligente", short: "Trasforma il tragitto in una scoperta", icon: "route",
    description: "Trova deviazioni interessanti tra il punto di partenza e la destinazione.",
    embedUrl: "https://london-by-mood.ppastorin.workers.dev/smart-navigation/?lang=it",
    meta: "Trova luoghi insoliti e deviazioni utili lungo un percorso a piedi a Londra.",
    headline: "Fai diventare il percorso parte della visita.",
    intro: ["Navigazione intelligente cerca luoghi London Advanced vicini al tragitto tra partenza e arrivo.", "Non sostituisce un navigatore turn-by-turn: aiuta a decidere quali deviazioni meritano tempo, con distanze configurabili e filtri per categoria."],
    facts: ["Passeggiate tra due punti", "Deviazioni da 200 o 500 metri", "Filtri per categoria", "Santander Cycles nelle vicinanze"],
    steps: [["Inserisci partenza e arrivo","Usa indirizzi o luoghi riconoscibili a Londra."],["Scegli la deviazione","Imposta 200 metri per restare vicino al percorso o 500 per ampliare la ricerca."],["Filtra i risultati","Seleziona le categorie che rendono interessante il tragitto."],["Apri il percorso","Controlla dettagli e indicazioni nel servizio di mappe prima di partire."]],
    includes: "Il motore usa la raccolta editoriale di London Advanced, il percorso a piedi, la distanza dal tragitto, le categorie selezionate e la disponibilità delle stazioni Santander Cycles più vicine.",
    limits: "I tempi e i percorsi dipendono dal servizio esterno di mappe e possono cambiare. Accessibilità, lavori stradali, chiusure e condizioni sul posto vanno verificati separatamente.",
    exampleTitle: "Aggiungere una scoperta a un tragitto di venti minuti.",
    scenario: "Devi camminare tra due quartieri centrali e puoi dedicare altri dieci minuti a una deviazione.",
    example: ["Inserisci partenza e destinazione reali.","Inizia con un raggio di 200 metri per limitare il tempo aggiuntivo.","Scegli una categoria, per esempio architettura o giardini.","Confronta le proposte e apri il percorso completo prima di partire."],
    outcome: "un tragitto ancora pratico, ma con un luogo che non avresti cercato in una lista tradizionale.",
    faqs: [["È un navigatore turn-by-turn?","No. Suggerisce deviazioni e apre le indicazioni esterne; il servizio di mappe resta responsabile del percorso."],["Quanto tempo aggiunge una deviazione?","Dipende dal raggio, dalla posizione del luogo e dalla rete stradale. La distanza in linea d’aria non equivale sempre al tempo a piedi."],["Le biciclette Santander sono in tempo reale?","La disponibilità proviene dai dati TfL e può cambiare rapidamente tra il controllo e l’arrivo."]]
  },
  {
    id: "london-by-mood", route: routes["/home/london-by-mood/"], enRoute: "/home/london-by-mood/",
    name: "Londra secondo l’umore", short: "Parti da come ti senti", icon: "spark",
    description: "Scegli un’atmosfera e scopri luoghi che le assomigliano, invece dell’ennesima lista generica.",
    embedUrl: "https://london-by-mood.ppastorin.workers.dev/?lang=it",
    meta: "Scegli un’atmosfera, una posizione e un tempo massimo per scoprire luoghi insoliti di Londra adatti al momento.",
    headline: "Inizia dall’atmosfera, non dalla classifica.",
    intro: ["Londra secondo l’umore propone luoghi della raccolta London Advanced in base a ciò che cerchi: tranquillità, sorpresa, bellezza, stranezza, carattere locale, verde, atmosfera o semplicemente voglia di vagare.", "La selezione combina compatibilità editoriale, posizione, tempo massimo e probabilità di accesso."],
    facts: ["Quando non sai cosa cercare", "Otto atmosfere diverse", "Partenza da indirizzo o CAP", "Limite di tempo configurabile"],
    steps: [["Scegli l’umore","Parti dalla sensazione che vuoi trovare, non da una categoria turistica."],["Indica da dove parti","Inserisci un indirizzo o CAP nell’area di Londra."],["Imposta il tempo","Scegli quanto sei disposto a camminare o viaggiare."],["Confronta le proposte","Leggi il motivo della scelta e verifica il percorso prima di partire."]],
    includes: "La graduatoria usa compatibilità con l’umore, qualità editoriale, distanza, tempo di viaggio stimato, probabilità di apertura e varietà dei risultati.",
    limits: "Gli umori sono valutazioni editoriali soggettive. Tempi e apertura possono cambiare; il risultato non sostituisce la verifica con il luogo o il servizio di trasporto.",
    exampleTitle: "Trovare un luogo tranquillo senza preparare un itinerario.",
    scenario: "Sei vicino a Charing Cross, hai circa 40 minuti e vuoi un posto tranquillo, non una grande attrazione.",
    example: ["Seleziona “Tranquillo”.","Inserisci la posizione di partenza e il tempo disponibile.","Confronta le proposte e il motivo per cui corrispondono all’umore.","Verifica apertura e percorso della scelta finale."],
    outcome: "una rosa breve di luoghi coerenti con il momento, non una classifica valida per chiunque.",
    faqs: [["Come viene stabilito l’umore di un luogo?","È un giudizio editoriale basato su atmosfera, carattere, contesto e esperienza della visita."],["I risultati più vicini appaiono sempre per primi?","No. La distanza conta, ma viene bilanciata con qualità, corrispondenza all’umore, accesso e varietà."],["Perché un luogo può non apparire?","Potrebbe essere troppo lontano, probabilmente chiuso, poco compatibile con l’umore o escluso per evitare risultati troppo simili."]]
  },
  {
    id: "loo-finder", route: routes["/loo/"], enRoute: "/loo/",
    name: "Trova un bagno", short: "Un bagno vicino, senza tentativi", icon: "loo",
    description: "Trova bagni pubblici verificati, servizi gratuiti e toilette utili vicino a te o a qualsiasi luogo di Londra.",
    embedUrl: "/it/loo/",
    meta: "Trova un bagno pubblico o una toilette utilizzabile vicino a te a Londra, con informazioni verificate su accesso, costi, orari e accessibilità.",
    headline: "Trova un bagno che puoi davvero usare.",
    intro: ["Trova un bagno parte da una domanda semplice: dove posso andare adesso senza perdere tempo con luoghi incerti?", "La selezione privilegia bagni pubblici, stazioni, musei gratuiti, grandi negozi e centri commerciali con servizi documentati. Pub e caffè sono esclusi salvo programmi pubblici verificati."],
    facts: ["Bagni vicino alla posizione attuale", "Ricerca vicino a un indirizzo o luogo", "Costi e condizioni di accesso", "Accessibilità e baby changing quando verificati"],
    steps: [["Scegli la ricerca","Usa la posizione attuale oppure inserisci un luogo, una stazione o un indirizzo di Londra."],["Confronta i risultati","La distanza conta più di tutto; un piccolo correttivo penalizza solo i servizi a pagamento o meno certi."],["Leggi le condizioni","Controlla costo, accesso, orari e posizione pratica prima di muoverti."],["Apri le indicazioni","Usa il collegamento per raggiungere il servizio e, se necessario, verifica la fonte ufficiale."]],
    includes: "La base dati combina fonti ufficiali TfL, amministrazioni locali, musei e gallerie, grandi negozi, centri commerciali e altre sedi con servizi verificabili. Ogni record conserva fonte, data di verifica, coordinate e attributi di accesso.",
    limits: "Un bagno può chiudere temporaneamente, essere fuori servizio o cambiare politica senza preavviso. Nei negozi e nelle sedi culturali la presenza del bagno non equivale sempre a un diritto formale di accesso senza acquisto.",
    exampleTitle: "Trovare rapidamente un bagno vicino a Westminster.",
    scenario: "Sei vicino a Westminster e vuoi evitare di entrare in locali a caso.",
    example: ["Cerca Westminster oppure usa la posizione attuale.","Confronta le opzioni ordinate per distanza reale.","Controlla se il servizio è gratuito, a pagamento o all’interno di una sede.","Apri le indicazioni e usa la fonte ufficiale se l’accesso è critico."],
    outcome: "una scelta pratica e trasparente, con meno tentativi e meno ambiguità.",
    faqs: [["Sono inclusi pub e caffè?","No, salvo sedi che partecipano a programmi pubblici o comunitari verificati."],["I bagni dei grandi negozi sono davvero pubblici?","Sono servizi presenti nel negozio; quando la fonte non garantisce accesso senza acquisto, l’app lo segnala invece di definirli bagni pubblici."],["Le informazioni sono in tempo reale?","No. Sono verificate e datate, ma guasti e chiusure temporanee possono sempre verificarsi."]]
  },
  {
    id: "charity-shops", route: routes["/charity-shops/"], enRoute: "/charity-shops/",
    name: "Negozi solidali", short: "Trova l’usato giusto vicino a te", icon: "charity",
    description: "Trova negozi solidali vicini e filtra per organizzazione, distanza e specialità.",
    embedUrl: "/it/strumenti/negozi-di-beneficenza/", native: true
  },
  {
    id: "bookshops", route: routes["/bookshops/"], enRoute: "/bookshops/",
    name: "Librerie", short: "Trova gli scaffali giusti", icon: "book",
    description: "Esplora librerie indipendenti, specializzate, dell'usato e storiche per argomento ed esperienza.",
    embedUrl: "/it/strumenti/librerie/", native: true
  },
  { id: "markets", route: "/it/strumenti/mercati/", enRoute: "/markets/", name: "Calendario dei mercati", short: "Scegli il prossimo mercato", icon: "calendar", description: "Trova mercatini delle pulci, usato, produttori e artigianato per data e zona.", embedUrl: "/it/strumenti/mercati/", native: true },
  {
    id: "day-trips", route: "/it/strumenti/gite-da-londra/", enRoute: "/day-trips/",
    name: "Gite da Londra", short: "Fino a tre ore da Londra", icon: "route",
    description: "Scopri coste, campagne e città storiche in treno o autobus. Filtra per durata del viaggio, data e interessi.",
    embedUrl: "/it/strumenti/gite-da-londra/", native: true
  },
  {
    id: "world-cuisines", route: worldCuisinesRoutes.it, enRoute: worldCuisinesRoutes.en,
    name: worldCuisines.it.nav, short: worldCuisines.it.short, icon: "cuisine",
    description: "Trova i ristoranti di quartiere a Londra per cucina, zona e prezzo.",
    embedUrl: worldCuisinesRoutes.it, native: true
  },
  {
    id: "departure-desk", route: departureDeskRoutes.it, enRoute: departureDeskRoutes.en,
    name: departureDesk.it.title, short: "Treni e metro in tempo reale · account gratuito", icon: "departures",
    description: departureDesk.it.intro,
    embedUrl: departureDeskRoutes.it, native: true
  }
];

function esc(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]); }

const meteoDressTool = { route: "/meteo-dress/", name: "Meteo Dress" };

export function meteoDressToolLinks() {
  return [...tools, meteoDressTool].map(({ route, name }) => {
    const current = route === meteoDressTool.route ? ' aria-current="page"' : "";
    return `<a href="${route}"${current}>${esc(name)}</a>`;
  });
}
function json(value) { return JSON.stringify(value, null, 2).replaceAll("<", "\\u003c"); }
function pairLinks(en, it) { return `<link rel="alternate" hreflang="en-GB" href="${origin}${en}">\n  <link rel="alternate" hreflang="it-IT" href="${origin}${it}">\n  <link rel="alternate" hreflang="x-default" href="${origin}${en}">`; }
function logo() { return `<svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5"/><path class="brand-needle" d="m23.7 10.3-3.2 10.2-10.2 3.2 3.2-10.2 10.2-3.2Z"/><circle class="brand-centre" cx="18" cy="18" r="2.2"/></svg>`; }

function nav(active = "") {
  const toolLinks = tools.map(t => `<a href="${t.route}"><span>${esc(t.short)}</span><strong>${esc(t.name)}</strong></a>`).join("");
  return `<header class="site-nav"><a class="wordmark" href="/it/" aria-label="Homepage London Advanced">${logo()}<span class="brand-name">London Advanced</span></a><nav class="desktop-nav" aria-label="Navigazione principale"><details class="nav-dropdown tools-menu"><summary>Strumenti</summary><div class="nav-menu-panel tools-menu-panel">${toolLinks}</div></details><a href="/it/the-other-london/">Guida</a><details class="nav-dropdown week-menu"><summary>Questa settimana</summary><div class="nav-menu-panel week-menu-panel"><a href="/it/#eventi"><span>Tre proposte in evidenza</span><strong>Highlights</strong></a><a href="/it/eventi/"${active === "events" ? ' aria-current="page"' : ""}><span>La selezione completa</span><strong>Tutti gli eventi</strong></a></div></details><a href="/it/#journal">Journal</a><a class="newsletter-nav" href="/it/#newsletter">Newsletter</a><a class="contact-nav" href="/it/#contatti">Contatti</a><details class="nav-dropdown project-menu"><summary${["about","methodology"].includes(active) ? ' aria-current="page"' : ""}>Progetto</summary><div class="nav-menu-panel project-menu-panel"><a href="/it/chi-sono/"${active === "about" ? ' aria-current="page"' : ""}><span>La persona e lo scopo</span><strong>Chi sono</strong></a><a href="/it/metodologia/"${active === "methodology" ? ' aria-current="page"' : ""}><span>Fonti, decisioni e limiti</span><strong>Metodologia</strong></a></div></details><details class="nav-dropdown community-menu"><summary>Community</summary><div class="nav-menu-panel community-menu-panel"><a href="https://www.facebook.com/groups/223988130303794/" target="_blank" rel="noopener"><span>Partecipa alla conversazione</span><strong>Gruppo Facebook ↗</strong></a><a href="https://www.instagram.com/londonadvanced" target="_blank" rel="noopener"><span>Segui le fotografie</span><strong>Instagram ↗</strong></a></div></details><a class="language-switch" href="${Object.entries(routes).find(([,it]) => it === currentRoute)?.[0] || "/"}" lang="en" hreflang="en-GB" aria-label="Passa alla versione inglese"><span aria-hidden="true">🌐</span>English</a></nav><a class="mobile-language-switch" href="${Object.entries(routes).find(([,it]) => it === currentRoute)?.[0] || "/"}" lang="en" hreflang="en-GB" aria-label="Passa alla versione inglese"><span aria-hidden="true">🌐</span>English</a><details class="nav-dropdown mobile-menu"><summary aria-label="Apri il menu"><span>Menu</span></summary><div class="nav-menu-panel mobile-menu-panel"><p class="mobile-menu-heading">Strumenti</p>${toolLinks}<p class="mobile-menu-heading">Esplora</p><a href="/it/the-other-london/"><span>The Other London</span><strong>Guida</strong></a><a href="/it/eventi/"><span>La selezione completa</span><strong>Eventi</strong></a><a href="/it/#journal"><span>Luoghi e idee</span><strong>Journal</strong></a><a href="/it/#newsletter"><span>Londra utile, ogni tanto</span><strong>Newsletter</strong></a><a href="/it/#contatti"><span>Domande e suggerimenti</span><strong>Contatti</strong></a><p class="mobile-menu-heading">Progetto</p><a href="/it/chi-sono/"><span>La persona e lo scopo</span><strong>Chi sono</strong></a><a href="/it/metodologia/"><span>Fonti, decisioni e limiti</span><strong>Metodologia</strong></a></div></details></header>`;
}

let currentRoute = "/it/";
function footer() { return `<footer><div><strong>London Advanced</strong><span>Strumenti indipendenti e appunti sul campo per una Londra meno ovvia.</span></div><div class="footer-meta"><a href="/it/eventi/">Questa settimana</a><a href="/it/chi-sono/">Chi sono</a><a href="/it/metodologia/">Metodologia</a><a href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Offrimi un flat white</a><a href="/it/#contatti">Contatti</a></div><small>© ${new Date().getFullYear()} Paolo Pastorino</small></footer>`; }

function head({ route, enRoute, title, description, type = "website", schema }) {
  return `<!doctype html><html lang="it-IT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${esc(description)}"><meta name="author" content="Paolo Pastorino"><meta name="robots" content="index,follow"><meta property="og:type" content="${type}"><meta property="og:site_name" content="London Advanced"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${origin}${route}"><meta property="og:image" content="${origin}/assets/london-map.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="${origin}${route}">${pairLinks(enRoute, route)}<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><title>${esc(title)}</title>${schema ? `<script type="application/ld+json">${json(schema)}</script>` : ""}<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&family=Libre+Caslon+Display&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">`;
}

function toolPage(t) {
  currentRoute = t.route;
  const schema = {"@context":"https://schema.org","@graph":[{"@type":"WebApplication","@id":`${origin}${t.route}#application`,name:t.name,url:`${origin}${t.route}`,description:t.meta,applicationCategory:"TravelApplication",operatingSystem:"Any",isAccessibleForFree:true,inLanguage:"it-IT",author:{"@id":`${origin}/#paolo-pastorino`},publisher:{"@id":`${origin}/#organization`},offers:{"@type":"Offer",price:"0",priceCurrency:"GBP"}},{"@type":"FAQPage",mainEntity:t.faqs.map(([q,a])=>({"@type":"Question",name:q,acceptedAnswer:{"@type":"Answer",text:a}}))},{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"London Advanced",item:`${origin}/it/`},{"@type":"ListItem",position:2,name:t.name,item:`${origin}${t.route}`}]}]};
  const steps = t.steps.map(([h,p],i)=>`<li><span>0${i+1}</span><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join("");
  const example = t.example.map(x=>`<li>${esc(x)}</li>`).join("");
  const faqs = t.faqs.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("");
  const facts = t.facts.map(x=>`<li>${esc(x)}</li>`).join("");
  const other = tools.filter(x=>x.id!==t.id).slice(0,3).map(x=>`<a href="${x.route}"><span>${esc(x.short)}</span><strong>${esc(x.name)} →</strong></a>`).join("");
  const html = `${head({route:t.route,enRoute:t.enRoute,title:t.seoTitle || `${t.name} | London Advanced`,description:t.meta,schema})}<link rel="stylesheet" href="/tool-page.css"></head><body class="tool-shell enriched-tool-page" data-tool-id="${t.id}" data-locale="it"><header class="tool-header"><a class="tool-brand" href="/it/" aria-label="Homepage London Advanced">${logo()}<span class="brand-name">London Advanced</span></a><div class="tool-title"><span>${esc(t.short)}</span><h1>${esc(t.name)}</h1></div><div class="tool-actions"><label class="visually-hidden" for="tool-switcher">Cambia strumento</label><select class="tool-switcher" id="tool-switcher" aria-label="Cambia strumento London Advanced"></select><a class="language-switch tool-language-switch" href="${t.enRoute}" lang="en" hreflang="en-GB" aria-label="Passa alla versione inglese"><span aria-hidden="true">🌐</span>English</a><button class="about-trigger" type="button" aria-haspopup="dialog" aria-controls="${t.id}-about">Info</button></div></header><main class="tool-stage"><div class="frame-status" role="status">Caricamento di ${esc(t.name)}…</div><iframe class="tool-frame" id="tool-frame" allow="geolocation; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe></main><dialog class="about-panel" id="${t.id}-about" aria-labelledby="${t.id}-title"><header class="panel-header"><div><span class="section-kicker">London Advanced</span><strong>Informazioni sullo strumento</strong></div><button class="panel-close" type="button">Chiudi <span aria-hidden="true">×</span></button></header><div class="panel-scroll"><article class="tool-information"><div class="information-lead"><div><span class="section-kicker">${esc(t.short)}</span><h2 id="${t.id}-title">${esc(t.headline)}</h2>${t.intro.map(p=>`<p>${esc(p)}</p>`).join("")}</div><aside class="quick-facts" aria-label="In breve"><span>Utile per</span><ul>${facts}</ul></aside></div><section class="information-section"><div class="information-heading"><span class="section-kicker">Come usarlo</span><h2>Parti dalla domanda, poi confronta.</h2></div><ol class="step-grid">${steps}</ol></section><div class="evidence-grid"><section><span class="section-kicker">Cosa comprende</span><h2>I segnali principali.</h2><p>${esc(t.includes)}</p></section><section><span class="section-kicker">Cosa sapere</span><h2>Uno strumento indipendente con limiti dichiarati.</h2><p>${esc(t.limits)}</p></section></div><section class="worked-example"><span class="section-kicker">Esempio pratico</span><h2>${esc(t.exampleTitle)}</h2><p class="example-scenario">${esc(t.scenario)}</p><ol>${example}</ol><p class="example-outcome"><strong>Il risultato utile:</strong> ${esc(t.outcome)}</p></section><section class="tool-questions"><span class="section-kicker">Domande frequenti</span><h2>Prima di usare il risultato.</h2><div class="question-list">${faqs}</div></section><section class="related-tools"><div class="information-heading"><span class="section-kicker">Continua a esplorare</span><h2>Prepara il resto della giornata.</h2></div><div class="related-grid">${other}</div><p class="related-support">Leggi <a href="/it/metodologia/">come vengono gestiti dati, aggiornamenti e limiti</a>.</p></section></article></div></dialog><a class="guide-strip" href="https://payhip.com/b/DrBE5" target="_blank" rel="noopener"><span>The Other London</span><strong>Organizza la parte pratica, poi scopri una Londra meno ovvia.</strong><span>Esplora la guida →</span></a><noscript>Questa pagina richiede JavaScript. <a href="${t.embedUrl}">Apri lo strumento direttamente</a>.</noscript><script src="/it/content.js"></script><script src="/it/tool-page.js"></script></body></html>`;
  return html;
}

function aboutPage() {
  currentRoute = routes["/about/"];
  const schema={"@context":"https://schema.org","@graph":[{"@type":"AboutPage","@id":`${origin}${currentRoute}#webpage`,url:`${origin}${currentRoute}`,name:"Paolo Pastorino e London Advanced",description:"La persona, lo scopo e i principi editoriali di London Advanced.",inLanguage:"it-IT",mainEntity:{"@id":`${origin}/#paolo-pastorino`},about:{"@id":`${origin}/#organization`}},{"@type":"Person","@id":`${origin}/#paolo-pastorino`,name:"Paolo Pastorino",jobTitle:"Fondatore ed editor",url:`${origin}${currentRoute}`,worksFor:{"@id":`${origin}/#organization`}},{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"London Advanced",item:`${origin}/it/`},{"@type":"ListItem",position:2,name:"Chi sono",item:`${origin}${currentRoute}`}]}]};
  return `${head({route:currentRoute,enRoute:"/about/",title:"Paolo Pastorino e London Advanced | Chi sono",description:"Conosci Paolo Pastorino, fondatore ed editor di London Advanced, guida indipendente alla Londra insolita e trascurata.",type:"profile",schema})}<link rel="stylesheet" href="/styles.css?v=20261020-2"><link rel="stylesheet" href="/editorial.css"></head><body class="editorial-page">${nav("about")}<main class="editorial-main"><section class="editorial-hero"><div class="editorial-hero-copy"><span class="editorial-kicker">London Advanced</span><h1>Londra, <em>guardata due volte.</em></h1><p>London Advanced è una guida indipendente, una community e un insieme di strumenti pratici per chi vuole superare la lista standard e capire meglio la città che ha intorno.</p></div><figure class="editorial-visual"><img src="/assets/london-map.jpg" alt="Mappa dei luoghi raccolti da London Advanced in tutta Londra" width="1560" height="1140"><figcaption class="visual-caption"><strong>Nato da anni trascorsi a camminare, pedalare e attraversare la città.</strong><span>Paolo Pastorino · Londra</span></figcaption></figure></section><div class="editorial-wrap"><section class="fact-grid" aria-label="London Advanced in breve"><div class="fact-card"><span>Vive a Londra</span><strong>Dal 2018</strong></div><div class="fact-card"><span>Esplorati personalmente</span><strong>1.450+ luoghi</strong></div><div class="fact-card"><span>The Other London</span><strong>124 pagine</strong></div><div class="fact-card"><span>Accesso pratico</span><strong>9 strumenti gratuiti</strong></div></section>${[
    ["01","Paolo","Ho costruito la guida che avrei voluto usare.",`<p>Sono Paolo Pastorino, fondatore ed editor di London Advanced. Mi sono trasferito a Londra nel 2018 e da allora l’ho esplorata a piedi, in bicicletta, in autobus e in metropolitana.</p><p>Questa esplorazione è diventata una mappa personale di oltre 1.450 luoghi entro la M25: edifici trascurati, piccoli musei, giardini, stranezze, panorami, mercati, spazi religiosi e quartieri che premiano la curiosità. La raccolta è nata da luoghi visitati, studiati e fotografati, non da destinazioni aggiunte soltanto per allungare una lista.</p><p>Mi interessa la Londra che si nasconde in piena vista: non necessariamente segreta, ma facile da ignorare quando vengono ripetuti sempre gli stessi monumenti e consigli.</p>`],
    ["02","Scopo","“Oltre l’ovvio” non significa cercare l’oscurità a tutti i costi.",`<p>London Advanced è pensato per residenti curiosi, visitatori abituali e persone alla prima visita disposte a uscire dall’itinerario predefinito. Non vuole rifiutare la Londra famosa, ma rendere più semplice scoprire e visitare il resto della città.</p><p>Un luogo entra nel progetto quando offre una storia, un’atmosfera, un dettaglio o un’esperienza che meritano tempo, e quando le informazioni aiutano qualcuno a decidere meglio se andarci.</p><div class="statement-box"><span>Il criterio editoriale</span><p>Consiglierei a un amico curioso di dedicare parte della sua giornata londinese a questo luogo, e saprei spiegargli perché?</p></div>`],
    ["03","Il progetto","Un’unica idea, espressa in modi diversi.",`<p><em>The Other London</em> è la guida di 124 pagine al centro del progetto: luoghi selezionati, fotografie originali, informazioni pratiche, mappe e suggerimenti nelle vicinanze.</p><p>I suoi nove strumenti gratuiti rispondono a domande più immediate: <a href="${tools[0].route}">controlla le condizioni attuali</a>, <a href="${tools[1].route}">confronta la pressione della folla</a>, <a href="${tools[2].route}">calcola le tariffe</a>, <a href="${tools[3].route}">trova deviazioni interessanti</a>, <a href="${tools[4].route}">scegli un luogo secondo l’umore</a>, usa <a href="${tools[5].route}">Trova un bagno per individuare un servizio verificato nelle vicinanze</a>, <a href="${tools[6].route}">trova negozi solidali vicini</a> oppure <a href="${tools[7].route}">scegli una libreria specializzata o dell’usato</a> oppure <a href="/meteo-dress/">prepara come vestirti con Meteo Dress</a>.</p><p>Il gruppo Facebook e Instagram trasformano lo stesso lavoro in una community di scoperte, fotografie, domande e aggiornamenti.</p>`],
    ["04","Selezione","Curato, verificato e dichiaratamente soggettivo.",`<p>I luoghi vengono scelti per carattere, storia, interesse visivo o storico, identità locale e valore pratico. Le visite personali e le fotografie originali sostengono la raccolta; le fonti ufficiali servono a controllare i dettagli che cambiano.</p><p>Gli eventi seguono un processo separato: devono corrispondere al punto di vista di London Advanced, superare la soglia di valore pubblicata ed essere verificati presso organizzatore, sede o altra fonte autorevole.</p><p>Il giudizio resta editoriale. Non tutti considerano lo stesso luogo tranquillo, bello, strano o degno di una deviazione. La <a href="/it/metodologia/">Metodologia</a> spiega prove e limiti.</p>`],
    ["05","Indipendenza","Le raccomandazioni non sono in vendita.",`<p>London Advanced è creato in modo indipendente e non è affiliato ai luoghi inclusi. Le sedi non pagano per entrare nella raccolta o ricevere una descrizione favorevole.</p><p><em>The Other London</em> è una guida a pagamento e alcuni collegamenti ai biglietti, chiaramente identificati, possono essere affiliati. Un’eventuale commissione non aumenta il prezzo pagato dal lettore e non determina le scelte editoriali.</p><p>London Advanced può ricevere contributi volontari tramite Ko-fi. Questi non influenzano le raccomandazioni editoriali, le classifiche o l’inclusione dei luoghi.</p><div class="statement-box"><span>Regola semplice</span><p>Se un collegamento può generare un guadagno, il rapporto deve essere visibile prima che qualcuno lo utilizzi.</p></div>`]
  ].map(([n,l,h,c])=>`<section class="editorial-section"><div class="section-label"><span class="section-number">${n}</span><strong>${l}</strong></div><div class="section-copy"><h2>${h}</h2>${c}</div></section>`).join("")}<section class="editorial-section"><div class="section-label"><span class="section-number">06</span><strong>Supporto</strong></div><div class="section-copy"><h2>Sostieni l’esplorazione indipendente di Londra</h2><p>London Advanced viene studiato, fotografato e mantenuto in modo indipendente. Gli strumenti e i contenuti editoriali restano gratuiti.</p><p>Se hai trovato qualcosa di utile, puoi offrirmi un flat white. I contributi aiutano a coprire hosting, mappe e servizi dati, ricerca e il tempo necessario per mantenere il progetto accurato e aggiornato.</p><p>Il sostegno è del tutto facoltativo e non influenza mai i luoghi che presento o consiglio.</p><p><a href="${KOFI_URL}" target="_blank" rel="noopener noreferrer">Offrimi un flat white</a></p></div></section></div></main>${footer()}<script src="/editorial.js"></script></body></html>`;
}

function methodologyPage(){
  currentRoute=routes["/methodology/"];
  const schema={"@context":"https://schema.org","@graph":[{"@type":"WebPage","@id":`${origin}${currentRoute}#webpage`,url:`${origin}${currentRoute}`,name:"Metodologia di London Advanced",description:"Fonti, decisioni editoriali, dati e limiti di London Advanced.",inLanguage:"it-IT",dateModified:"2026-09-22",author:{"@id":`${origin}/#paolo-pastorino`},publisher:{"@id":`${origin}/#organization`}},{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"London Advanced",item:`${origin}/it/`},{"@type":"ListItem",position:2,name:"Metodologia",item:`${origin}${currentRoute}`}]}]};
  const sections=[
    ["01","Selezione dei luoghi","Criteri editoriali prima della quantità.",`<p>La raccolta parte da visite, ricerche e fotografie originali. Un luogo viene valutato per carattere, storia, interesse visivo o storico, identità locale e utilità per chi cerca una Londra diversa dall’itinerario standard.</p><p>Essere famoso non basta; essere sconosciuto non è automaticamente un merito. Orari e accesso vengono controllati con fonti ufficiali, ma possono cambiare.</p>`],
    ["02","Pressione della folla","Una stima dell’esperienza circostante, non un conteggio.",`<p><a href="${tools[1].route}">Evita la folla</a> stima quanto potrebbe risultare intenso il contesto intorno a un luogo ora e nelle tre ore successive. Combina intensità turistica editoriale, profili storici TfL NUMBAT, condizioni di trasporto disponibili, fascia oraria e accessibilità prevista.</p><p>Il risultato è più utile per confrontare luoghi o orari. Se un segnale live manca, il modello usa soltanto le evidenze disponibili: non inventa un’osservazione.</p><div class="statement-box"><span>Distinzione importante</span><p>Un ingresso tranquillo può trovarsi in un quartiere molto affollato. Lo strumento stima la pressione intorno alla visita, non le persone visibili in una fotografia.</p></div>`],
    ["03","Fonti dei dati","Cosa utilizzano gli strumenti.",`<div class="source-table-wrap"><table class="source-table"><thead><tr><th>Fonte</th><th>Utilizzo</th><th>Strumenti</th></tr></thead><tbody><tr><td>Transport for London</td><td>Stato della rete, profili delle stazioni, Santander Cycles e condizioni di trasporto</td><td>Dashboard, Evita la folla, Navigazione</td></tr><tr><td>National Rail</td><td>Informazioni correnti sui servizi ferroviari</td><td>Dashboard</td></tr><tr><td>Met Office</td><td>Osservazioni e previsioni meteo</td><td>Dashboard</td></tr><tr><td>London Air Quality Network</td><td>Letture delle stazioni di monitoraggio</td><td>Dashboard</td></tr><tr><td>Ticketmaster Discovery API</td><td>Eventi prenotabili</td><td>Dashboard</td></tr><tr><td>OpenStreetMap Nominatim</td><td>Ricerca di indirizzi e CAP</td><td>Londra secondo l’umore</td></tr><tr><td>Dati editoriali London Advanced</td><td>Descrizioni, categorie, intensità turistica, umori e contesto</td><td>Tutti gli strumenti di scoperta</td></tr></tbody></table></div><p>Alcune informazioni live vengono memorizzate per pochi minuti per mantenere il servizio rapido e limitare richieste inutili.</p>`],
    ["04","Eventi","Raccomandazioni editoriali ed elenchi commerciali sono prodotti diversi.",`<p>La <a href="/it/eventi/">selezione settimanale</a> è volutamente breve. Le proposte vengono raccolte da pubblicazioni, newsletter e fonti dirette, poi valutate per carattere locale, accesso insolito, storia e valore.</p><ol class="method-steps"><li><strong>Coerenza</strong><p>Deve esserci un motivo chiaro per includere l’evento.</p></li><li><strong>Valore</strong><p>La selezione privilegia eventi gratuiti o economici, normalmente fino a £15, con punteggio editoriale almeno 7/10.</p></li><li><strong>Verifica</strong><p>Data, orario, luogo, prezzo e prenotazione vengono controllati presso una fonte autorevole.</p></li><li><strong>Scadenza</strong><p>I duplicati vengono rimossi e gli eventi scaduti escono dal feed.</p></li></ol><p>La selezione viene preparata normalmente domenica e giovedì. La pagina ufficiale dell’evento resta sempre autorevole per cambiamenti dell’ultimo minuto.</p>`],
    ["05","Collegamenti commerciali","I rapporti commerciali vengono dichiarati.",`<p><em>The Other London</em> è una guida digitale a pagamento. Gli strumenti gratuiti possono contenere collegamenti a servizi esterni di prenotazione o vendita.</p><p>Alcuni link Ticketmaster sono affiliati. London Advanced può ricevere una commissione senza aumentare il prezzo del cliente. Questi collegamenti sono identificati e usano l’attributo sponsored.</p><p>L’affiliazione non decide quali luoghi o eventi entrano nella selezione editoriale indipendente.</p>`],
    ["06","Aggiornamenti e limiti","Londra cambia più rapidamente di qualsiasi guida.",`<p>Le dashboard live si aggiornano dalle rispettive fonti e possono usare una breve cache. Gli eventi editoriali vengono aggiornati domenica e giovedì. Le tariffe vengono riviste quando TfL pubblica nuovi prezzi; luoghi e metodologia vengono corretti quando emergono cambiamenti affidabili.</p><ul><li>I feed live possono essere incompleti o temporaneamente indisponibili.</li><li>Le previsioni di folla non sono garanzie di sicurezza, accessibilità o capacità.</li><li>I tempi di viaggio non sostituiscono un journey planner live.</li><li>Orari, accesso, prezzi e prenotazioni possono cambiare senza preavviso.</li><li>Le valutazioni editoriali restano soggettive.</li></ul><p>Per viaggi urgenti o visite con esigenze particolari, conferma sempre la situazione con l’operatore, l’organizzatore o la sede.</p>`]
  ];
  return `${head({route:currentRoute,enRoute:"/methodology/",title:"Metodologia | London Advanced",description:"Come London Advanced seleziona luoghi ed eventi, stima la pressione della folla, usa dati esterni e gestisce i link affiliati.",type:"article",schema})}<link rel="stylesheet" href="/styles.css?v=20261020-2"><link rel="stylesheet" href="/editorial.css"></head><body class="editorial-page">${nav("methodology")}<main class="editorial-main"><section class="editorial-hero methodology-hero"><div class="editorial-hero-copy"><span class="editorial-kicker">Metodologia</span><h1>Come vengono prese <em>le decisioni.</em></h1><p>London Advanced combina esperienza diretta, giudizio editoriale, dati esterni e controlli sulle fonti. Questa pagina spiega che cosa misurano gli strumenti, che cosa non possono sapere e come vengono gestiti i rapporti commerciali.</p></div><div class="methodology-index"><span>In questa pagina</span><ol><li>Selezione dei luoghi</li><li>Pressione della folla</li><li>Fonti dei dati</li><li>Verifica degli eventi</li><li>Collegamenti commerciali</li><li>Aggiornamenti e limiti</li></ol></div></section><div class="editorial-wrap">${sections.map(([n,l,h,c])=>`<section class="editorial-section"><div class="section-label"><span class="section-number">${n}</span><strong>${l}</strong></div><div class="section-copy"><h2>${h}</h2>${c}</div></section>`).join("")}</div></main>${footer()}<script src="/editorial.js"></script></body></html>`;
}

function contentJs(){return `window.LONDON_ADVANCED=${json({brand:{name:"London Advanced",strapline:"Londra oltre l’ovvio",author:"Paolo Pastorino"},links:{home:"/it/",guide:"https://payhip.com/b/DrBE5",guideStore:"https://payhip.com/TheOtherLondon",guideLanding:"/it/the-other-london/",facebook:"https://www.facebook.com/groups/223988130303794/",instagram:"https://www.instagram.com/londonadvanced"},apps:tools.map(({id,name,short,description,route,embedUrl,icon})=>({id,name,short,description,href:route,embedUrl,icon})),stories:[{category:"Londra tranquilla",title:"Eel Pie Island",text:"Un’isola privata sul Tamigi con un passato musicale e creativo straordinario."},{category:"Passeggiate",title:"Parkland Walk",text:"Un percorso verde lungo una vecchia ferrovia nel nord di Londra."},{category:"Giardini",title:"Mount Street Gardens",text:"Un giardino appartato di Mayfair, modellato dagli edifici che lo circondano."}],analytics:{googleAnalyticsId:"G-3ZQEZ6R171",cloudflareBeaconToken:"354ac0e9140348778ef0ff51cf476480"}})};\n`;}


function addMeteoDressPromotion(source) {
  const menuLink = `
    <a href="${meteoDressTool.route}" data-track="app-menu:${meteoDressTool.name}">
      <span>Come vestirsi con il meteo di Londra</span>
      <strong>${meteoDressTool.name}</strong>
    </a>`;
  const banner = `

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
    </section>`;
  const menuFunction = `function toolMenuLinks() {
  const appLinks = DATA.apps.map(app => \`
    <a href="\${app.href}" data-track="app-menu:\${app.name}">
      <span>\${app.short}</span>
      <strong>\${app.name}</strong>
    </a>\`).join("");
  return appLinks + ${JSON.stringify(menuLink)};
}`;

  let out = source.replace(/function toolMenuLinks\(\) \{[\s\S]*?\n\}/, menuFunction);
  out = out
    .replace("Guida indipendente di Londra · 7 strumenti gratuiti", "Guida indipendente di Londra · 9 strumenti gratuiti")
    .replace("Sette strumenti mirati.", "Nove strumenti mirati.")
    .replace('    </section>\n\n    <section id="tools" class="tools section-wrap">', `    </section>${banner}\n\n    <section id="tools" class="tools section-wrap">`);
  return out;
}

function transformAppJs(source){
  const supportPairs=[
    ["Support independent London exploration","Sostieni l’esplorazione indipendente di Londra"],
    ["Found something useful? Help keep London Advanced independent.","Hai trovato qualcosa di utile? Aiuta London Advanced a restare indipendente."],
    ["The tools and field notes remain free. A flat white helps cover hosting, mapping, data services and the time spent researching and keeping everything current.","Gli strumenti e gli articoli restano gratuiti. Un flat white aiuta a coprire hosting, mappe, servizi dati e il tempo dedicato alla ricerca e agli aggiornamenti."]
  ];
  const pressPairs=[
    ["Press &amp; media","Stampa &amp; media"],
    ["Information, facts and media assets","Informazioni, dati e materiali per i media"],
    ["/press/","/it/stampa/"]
  ];
  const pairs=[["Independent London guide · 11 free tools","Guida indipendente di Londra · 12 strumenti gratuiti"],["Eleven focused tools. No account, no app download and no generic recommendations.","Dodici strumenti mirati. Nessun account, nessuna app da scaricare e nessun consiglio generico."],["en-GB","it-IT"],["title_en","title_it"],["summary_en","summary_it"],["Open tool","Apri strumento"],["Find it in the guide","Scoprilo nella guida"],["Facebook group","Gruppo Facebook"],["Join the discussion","Partecipa alla conversazione"],["Follow the photography","Segui le fotografie"],["The person and purpose","La persona e lo scopo"],["Sources, decisions and limits","Fonti, decisioni e limiti"],[">About<",">Chi sono<"],[">Methodology<",">Metodologia<"],["Tools","Strumenti"],["Explore","Esplora"],["Weekend selections","Selezione del weekend"],["This week","Questa settimana"],["Three featured selections","Tre proposte in evidenza"],["The complete weekend edit","La selezione completa"],["All events","Tutti gli eventi"],["Places and ideas","Luoghi e idee"],["Useful London, occasionally","Londra utile, ogni tanto"],["Questions and suggestions","Domande e suggerimenti"],["Contact me","Contatti"],["Community","Community"],["Booking required","Prenotazione obbligatoria"],["Booking recommended","Prenotazione consigliata"],["Drop in","Ingresso libero"],["Ad · Book on Ticketmaster","Pubblicità · Prenota su Ticketmaster"],["Check details","Controlla i dettagli"],["We may earn a commission at no extra cost to you.","Potremmo ricevere una commissione senza costi aggiuntivi per te."],["Where","Dove"],["Access","Accesso"],["Last edited","Ultimo aggiornamento"],["London time","ora di Londra"],["See the complete edit","Vedi la selezione completa"],["Discuss in the Facebook group","Parlane nel gruppo Facebook"],["See all ","Vedi tutte le "],[" weekend pick"," proposte del weekend"],["Independent London guide · 8 free tools","Guida indipendente di Londra · 9 strumenti gratuiti"],["The city beyond","La città oltre"],["the obvious.","l’ovvio."],["Find unusual places, make smarter journeys and see what London feels like before you set out.","Trova luoghi insoliti, organizza spostamenti più intelligenti e scopri l’atmosfera di Londra prima di partire."],["Explore the tools","Esplora gli strumenti"],["Discover the guide","Scopri la guida"],["Map of London showing places included in London Advanced","Mappa di Londra con i luoghi inclusi in London Advanced"],["places beyond the standard lists","luoghi oltre le solite liste"],["Practical London","Londra pratica"],["Choose what you need now.","Scegli ciò che ti serve adesso."],["Eight focused tools. No account, no app download and no generic recommendations.","Nove strumenti mirati. Nessun account, nessuna app da scaricare e nessun consiglio generico."],["Twice-weekly edit","Selezione bisettimanale"],["THIS WEEK","QUESTA SETTIMANA"],["BEYOND THE OBVIOUS","OLTRE L’OVVIO"],["Three free or unusually good-value London events, selected for access, local character and a story worth following.","Tre eventi gratuiti o dal valore insolito, scelti per accessibilità, carattere locale e una storia che merita di essere seguita."],["Updated Sunday and Thursday","Aggiornato domenica e giovedì"],["A field guide for people who would rather look twice.","Una guida sul campo per chi preferisce guardare due volte."],["Handpicked places, practical details, original photography and map links—designed to help you find the London that standard guides miss.","Luoghi selezionati, dettagli pratici, fotografie originali e mappe per trovare la Londra che le guide standard trascurano."],["Buy the full guide","Acquista la guida completa"],["See the free sample","Guarda l’anteprima gratuita"],["Field notes","Appunti sul campo"],["Three places to start.","Tre luoghi da cui iniziare."],["Unusual corners, quiet routes and overlooked details selected from The Other London.","Angoli insoliti, percorsi tranquilli e dettagli trascurati scelti da The Other London."],["The London letter","La lettera da Londra"],["Useful London, only when it’s worth sending.","Londra utile, solo quando vale la pena scrivere."],["There is no weekly quota. I send an occasional, carefully edited note when I have genuinely useful places, routes or events to share—never more than two or three times in a month.","Non esiste una quota settimanale. Invio una nota occasionale e curata quando ho luoghi, percorsi o eventi davvero utili da condividere: mai più di due o tre volte al mese."],["No spam","Niente spam"],["No filler and no inbox-filling schedule.","Niente riempitivi e nessun calendario che intasa la posta."],["Properly curated","Curata davvero"],["Selected, checked and written by Paolo.","Selezionata, verificata e scritta da Paolo."],["Useful by design","Utile per scelta"],["Places, routes and events worth acting on.","Luoghi, percorsi ed eventi che meritano un’azione."],["Email address","Indirizzo email"],["Join the newsletter","Iscriviti alla newsletter"],["By subscribing, you agree to receive occasional emails from London Advanced. No spam. Unsubscribe at any time.","Iscrivendoti accetti di ricevere email occasionali da London Advanced. Niente spam. Puoi cancellarti in qualsiasi momento."],["Get in touch","Contatti"],["Seen something worth sharing?","Hai visto qualcosa che vale la pena condividere?"],["Send a question, correction or London suggestion. I read every genuine message.","Invia una domanda, una correzione o un suggerimento su Londra. Leggo ogni messaggio autentico."],[">Name<",">Nome<"],[">Message<",">Messaggio<"],["Send message","Invia messaggio"],["Protected by invisible spam checks. No CAPTCHA.","Protetto da controlli antispam invisibili. Nessun CAPTCHA."],["London is better when knowledge is shared.","Londra è migliore quando la conoscenza viene condivisa."],["Independent tools and field notes for a less obvious London.","Strumenti indipendenti e appunti sul campo per una Londra meno ovvia."],["Buy me a flat white","Offrimi un flat white"],["/events/","/it/eventi/"],["/about/","/it/chi-sono/"],["/methodology/","/it/metodologia/"],["/newsletter/thanks/","/newsletter/thanks/"],["/newsletter/","/it/#newsletter"],["/thank-you/","/thank-you/"],["href=\"#events\"","href=\"#eventi\""],["id=\"events\"","id=\"eventi\""],["id=\"contact\"","id=\"contatti\""],["data-scroll-target=\"contact\"","data-scroll-target=\"contatti\""]];
  const photoPairs = [
    ["New · the photographs beyond the calendar","Novità · le fotografie oltre il calendario"],
    ["Twelve London photographs, yours to print.","Dodici fotografie di Londra, da stampare come vuoi."],
    ["Buy a favourite image for £4.99 or get the complete high-resolution collection for £24.99. Each photograph comes in a clean edition and an artist-signed edition for personal printing and display.","Acquista la tua immagine preferita a £4,99 oppure l’intera collezione ad alta risoluzione a £24,99. Ogni fotografia è inclusa in versione pulita e firmata dall’autore, per la stampa e l’esposizione a uso personale."],
    ["Explore the photography collection","Scopri la collezione fotografica"],
    ["Get all 12 photographs","Acquista tutte le 12 fotografie"],
    ["Barbican photograph from the London Advanced collection","Fotografia del Barbican dalla collezione London Advanced"],
    ["href=\"/photos/\"","href=\"/it/fotografie/\""]
  ];
  pairs.unshift(
    ["Independent London guide · 12 free tools", "Guida indipendente di Londra · 13 strumenti gratuiti"],
    ["Twelve focused tools. No account, no app download and no generic recommendations.", "Tredici strumenti mirati. Nessun account, nessuna app da scaricare e nessun consiglio generico."],
    ...pressPairs, ...supportPairs, ...photoPairs
  );
  pairs.push(["Explore the guide","Esplora la guida"]);
  let out=source;
  for(const [a,b] of pairs) out=out.split(a).join(b);
  const legalPairs = [
    ["Privacy notice", "Informativa sulla privacy"],
    ["Privacy details", "Dettagli sulla privacy"],
    ["Copyright &amp; use", "Copyright e uso"],
    ["All rights reserved.", "Tutti i diritti riservati."],
    ["/privacy/", "/it/privacy/"],
    ["/copyright/", "/it/copyright/"]
  ];
  for (const [a, b] of legalPairs) out = out.split(a).join(b);

  // Copy on the English homepage evolves independently. These cleanup pairs
  // deliberately run after the broad replacements above, which can otherwise
  // leave hybrid strings such as "Discuss in the Gruppo Facebook".
  const homepageCleanupPairs=[
    ["Find unusual places and things to do in London, make smarter journeys and see what the city feels like before you set out.","Trova luoghi insoliti, organizza spostamenti più intelligenti e scopri l’atmosfera di Londra prima di partire."],
    ["Find unusual things to do →","Scopri la guida →"],
    ["Discuss in the Gruppo Facebook →","Parlane nel gruppo Facebook →"],
    ["Cover of The Other London guide","Copertina della guida The Other London"],
    ["124 pages","124 pagine"],
    ["110 unusual things to do and places to see across London.","Una guida sul campo per chi preferisce guardare due volte."],
    ["Handpicked walks, small museums, overlooked buildings, oddities, gardens, markets and viewpoints—with practical details, original photography and map links.","Luoghi selezionati, dettagli pratici, fotografie originali e mappe per trovare la Londra che le guide standard trascurano."],
    ["Explore 110 unusual London places","Esplora la guida"],
    ["Esplora 110 unusual London places","Esplora la guida"],
    ["By subscribing, you agree to receive occasional emails from London Advanced. Niente spam. Unsubscribe at any time.","Iscrivendoti accetti di ricevere email occasionali da London Advanced. Niente spam. Puoi cancellarti in qualsiasi momento."],
    ["Subscription is temporarily unavailable. Please try again.","L’iscrizione non è momentaneamente disponibile. Riprova tra poco."],
    ["The message could not be sent. Please check the form and try again.","Non è stato possibile inviare il messaggio. Controlla il modulo e riprova."],
    ["Please wait a minute before sending another message.","Attendi un minuto prima di inviare un altro messaggio."],
    ["The message could not be sent. Your text has been kept, so you can try again.","Non è stato possibile inviare il messaggio. Il testo è stato conservato: puoi riprovare."],
    ["Please wait a minute before trying again.","Attendi un minuto prima di riprovare."],
    ["Enter a valid email address.","Inserisci un indirizzo email valido."],
    ["Help improve London Advanced?","Aiutaci a migliorare London Advanced"],
    ["Allow anonymous Google Analytics measurement. The site works without it.","Consenti la misurazione anonima con Google Analytics. Il sito funziona anche senza."],
    ["Allow Google Analytics measurement. The site works without it.","Consenti la misurazione con Google Analytics. Il sito funziona anche senza."],
    ["No thanks","No, grazie"],
    ["Allow analytics","Consenti"],
    ["London Advanced home — back to top","Homepage London Advanced — torna all’inizio"],
    ["Open navigation menu","Apri il menu di navigazione"],
    ["Main navigation","Navigazione principale"],
    ["Newsletter promise","Promessa della newsletter"],
    ["href=\"#contact\"","href=\"#contatti\""],
    ["proposte del weekends","proposte del weekend"],
    [">LIVE<",">DAL VIVO<"],
    [">NOW +3H<",">ORA +3H<"],
    [">ZONES 1–2<",">ZONE 1–2<"],
    [">FARE CHECK<",">CONTROLLO TARIFFE<"],
    [">QUIET<",">TRANQUILLA<"],
    [">CURIOUS<",">CURIOSA<"]
  ];
  for(const [a,b] of homepageCleanupPairs) out=out.split(a).join(b);
  out = out.replace(/\n+    <section class="calendar-promo"[\s\S]*?<\/section>\n+/, "\n\n");
  out=out.replaceAll(
    "escapeHtml(event.price.display)",
    'escapeHtml(event.price.display.replace(/^Free\\b/i, "Gratis").replace(/\\bpumpkin\\b/gi, "zucca").replace(/\\bper person\\b/gi, "a persona"))'
  );
  return addMeteoDressPromotion(out.replaceAll("Esplora the tools","Esplora gli strumenti").replaceAll(">Guide<",">Guida<").replaceAll('"#events"','"#eventi"')
    .replaceAll("hreflang=\"${DATA.links.home === '/it/' ? 'it-IT' : 'it-IT'}\"", "hreflang=\"${DATA.links.home === '/it/' ? 'en-GB' : 'it-IT'}\""));
}

function transformEventsJs(source){
  const pairs=[["en-GB","it-IT"],["title_en","title_it"],["summary_en","summary_it"],["Booking required","Prenotazione obbligatoria"],["Booking recommended","Prenotazione consigliata"],["Drop in","Ingresso libero"],["Architecture","Architettura"],["Art & design","Arte e design"],["Community","Community"],["Heritage & history","Patrimonio e storia"],["Local culture","Cultura locale"],["Nature","Natura"],["Talk","Incontro"],["Urban exploration","Esplorazione urbana"],["Ad · Book on Ticketmaster","Pubblicità · Prenota su Ticketmaster"],["Check official details","Controlla i dettagli ufficiali"],["We may earn a commission at no extra cost to you.","Potremmo ricevere una commissione senza costi aggiuntivi per te."],[">Venue<",">Luogo<"],[">Address<",">Indirizzo<"],[">Access<",">Accesso<"],["No current events","Nessun evento attuale"],["Last edited","Ultimo aggiornamento"],["Events temporarily unavailable","Eventi temporaneamente non disponibili"]];
  let out=source;
  for(const[a,b]of pairs)out=out.split(a).join(b);
  return out
    .replace('${group.events.length} event${group.events.length === 1 ? "" : "s"}', '${group.events.length} evento${group.events.length === 1 ? "" : "i"}')
    .replace('${events.length} verified event${events.length === 1 ? "" : "s"}', '${events.length} ${events.length === 1 ? "evento verificato" : "eventi verificati"}');
}

function localizeItalianNavigation(source) {
  return source
    .replaceAll('data-scroll-target="contatti">Contact</button>', 'data-scroll-target="contatti">Contatti</button>')
    .replaceAll('>Project</summary>', '>Il Progetto</summary>')
    .replaceAll('>Progetto</summary>', '>Il Progetto</summary>')
    .replaceAll('mobile-menu-heading">Project</p>', 'mobile-menu-heading">Il Progetto</p>')
    .replaceAll('mobile-menu-heading">Progetto</p>', 'mobile-menu-heading">Il Progetto</p>')
    .replaceAll('>Community</summary>', '>Social</summary>')
    .replaceAll('mobile-menu-heading">Community</p>', 'mobile-menu-heading">Social</p>');
}

function activeItalianEvents(feed) {
  const now = Date.parse(feed.generated_at);
  return feed.events.filter(event => event.publication_status === "approved" &&
    Number.isInteger(event.advanced?.score) && event.advanced.score >= 7 &&
    Date.parse(event.publish_at) <= now && Date.parse(event.expire_at) > now)
    .sort((a,b) => Date.parse(a.start) - Date.parse(b.start));
}

function italianDate(value, withTime = false) {
  return new Intl.DateTimeFormat("it-IT", withTime
    ? { day:"numeric", month:"long", hour:"2-digit", minute:"2-digit", timeZone:"Europe/London" }
    : { weekday:"long", day:"numeric", month:"long", timeZone:"Europe/London" }).format(new Date(value));
}

function renderItalianEvents(events) {
  const category = {"architecture":"Architettura","art-design":"Arte e design","community":"Community","heritage-history":"Patrimonio e storia","local-culture":"Cultura locale","nature":"Natura","talk":"Incontro","urban-exploration":"Esplorazione urbana"};
  const groups = new Map();
  for (const event of events) {
    const day = new Intl.DateTimeFormat("en-CA", {year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Europe/London"}).format(new Date(event.start));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(event);
  }
  const time = new Intl.DateTimeFormat("it-IT", {hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Europe/London"});
  return [...groups.values()].map(group => `<section class="events-day"><div class="events-day-heading"><span>${esc(italianDate(group[0].start))}</span><small>${group.length} ${group.length === 1 ? "evento" : "eventi"}</small></div><div class="events-day-grid">${group.map(event => {
    const access = event.booking.required ? "Prenotazione obbligatoria" : event.booking.status === "recommended" ? "Prenotazione consigliata" : "Ingresso libero";
    return `<article class="events-list-card" id="event-${esc(event.id)}"><div class="events-list-meta"><span>${esc(category[event.category] || event.category)}</span><strong>${event.price.amount_gbp === 0 ? "Gratuito" : esc(event.price.display)}</strong></div><div class="events-list-copy"><p class="events-list-time">${esc(`${time.format(new Date(event.start))}–${time.format(new Date(event.end))}`)}</p><h3>${esc(event.title_it || event.title_en)}</h3><p>${esc(event.summary_it || event.summary_en)}</p></div><dl class="events-list-details"><div><dt>Luogo</dt><dd>${esc(event.venue.name)}</dd></div><div><dt>Indirizzo</dt><dd>${esc(event.venue.address)}, ${esc(event.venue.postcode)}</dd></div><div><dt>Accesso</dt><dd>${esc(access)}</dd></div></dl><div class="events-list-action-group"><a class="events-list-action" href="${esc(event.official_url)}" target="_blank" rel="noopener noreferrer" data-event-id="${esc(event.id)}">Controlla i dettagli ufficiali <span aria-hidden="true">↗</span></a></div></article>`;
  }).join("")}</div></section>`).join("");
}

function eventsPage(feed){
  currentRoute=routes["/events/"];
  const active=activeItalianEvents(feed);
  const schema={"@context":"https://schema.org","@graph":[{"@type":"CollectionPage","@id":`${origin}${currentRoute}#webpage`,url:`${origin}${currentRoute}`,name:"Eventi insoliti a Londra questa settimana",description:"Una selezione bisettimanale di eventi londinesi insoliti, gratuiti o economici, verificati presso gli organizzatori.",inLanguage:"it-IT",dateModified:feed.generated_at,author:{"@id":`${origin}/#paolo-pastorino`},publisher:{"@id":`${origin}/#organization`}},{"@type":"ItemList",numberOfItems:active.length,itemListElement:active.map((e,i)=>({"@type":"ListItem",position:i+1,item:{"@type":"Event",name:e.title_it||e.title_en,description:e.summary_it||e.summary_en,startDate:e.start,endDate:e.end,url:e.official_url,eventStatus:"https://schema.org/EventScheduled",eventAttendanceMode:"https://schema.org/OfflineEventAttendanceMode",location:{"@type":"Place",name:e.venue.name,address:{"@type":"PostalAddress",streetAddress:e.venue.address,postalCode:e.venue.postcode,addressLocality:"London",addressCountry:"GB"}}}}))}]};
  const eventMarkup=renderItalianEvents(active);
  const first=active[0], last=active.at(-1);
  const range=active.length ? `${italianDate(first.start)} – ${italianDate(last.end)} · Ultimo aggiornamento ${italianDate(feed.generated_at,true)}` : "Aggiornato domenica e giovedì";
  return `${head({route:currentRoute,enRoute:"/events/",title:"Eventi insoliti a Londra questa settimana | London Advanced",description:"Scopri eventi insoliti, gratuiti o economici a Londra questa settimana, verificati presso gli organizzatori.",schema})}<link rel="stylesheet" href="/styles.css?v=20261020-2"></head><body class="events-page">${nav("events")}<main><section class="events-page-hero"><div><span class="eyebrow">Oltre l’ovvio · selezione bisettimanale</span><h1>Eventi insoliti a Londra,<br><em>questa settimana.</em></h1></div><div class="events-page-intro"><p>Eventi gratuiti o economici scelti per accesso insolito, carattere locale e una storia che merita di essere seguita. Ogni proposta viene controllata presso l’organizzatore prima della pubblicazione.</p><span data-events-range>${esc(range)}</span></div></section><section class="events-list-wrap" aria-labelledby="events-list-title"><div class="events-list-toolbar"><h2 id="events-list-title">La selezione completa</h2><span data-events-count aria-live="polite">${active.length} ${active.length === 1 ? "evento verificato" : "eventi verificati"}</span></div><div class="events-list" data-events-list aria-live="polite"${active.length ? "" : " hidden"}>${eventMarkup}</div><div class="events-empty" data-events-empty${active.length ? " hidden" : ""}><h2>La selezione attuale è terminata.</h2><p>La prossima selezione verificata viene pubblicata domenica e giovedì.</p><a class="button dark" href="/it/">Torna a London Advanced</a></div></section><section class="events-page-pathways"><div class="events-pathways-heading"><span class="eyebrow">Organizza il resto della giornata</span><h2>Trasforma un evento in un percorso migliore.</h2><p>Controlla le condizioni live, trova una deviazione interessante o confronta la pressione prevista intorno alla destinazione.</p></div><div class="events-pathways-grid"><a href="${tools[0].route}"><span>Meteo, trasporti e qualità dell’aria</span><strong>Apri la Dashboard →</strong></a><a href="${tools[3].route}"><span>Luoghi interessanti vicino al percorso</span><strong>Crea un percorso migliore →</strong></a><a href="${tools[1].route}"><span>Pressione prevista ora e più tardi</span><strong>Confronta la folla →</strong></a></div><p class="events-method-link">Leggi <a href="/it/metodologia/">come vengono selezionati e verificati gli eventi</a>.</p></section></main>${footer()}<script src="/it/content.js"></script><script src="/it/eventi/events.js"></script></body></html>`;
}

function injectEnglishPair(html,enRoute,itRoute){
  // Some English pages are maintained as built HTML. Remove the previous
  // bottom-of-menu switch before placing the control in the header.
  html=html.replace(/<a class="language-switch(?: tool-language-switch)?"[^>]*>IT<\/a>/g,"")
    .replace(/<a class="mobile-language-switch"[^>]*><span>Lingua<\/span><strong>Italiano<\/strong><\/a>/g,"");
  if(!html.includes('<link rel="alternate" hreflang="it-IT"')) html=html.replace(/<link rel="canonical"[^>]+>/,m=>`${m}\n  ${pairLinks(enRoute,itRoute)}`);
  const desktop=`<a class="language-switch" href="${itRoute}" lang="it" hreflang="it-IT" aria-label="Switch to the Italian version"><span aria-hidden="true">🌐</span>Italiano</a>`;
  if(!html.includes('class="language-switch"')) html=html.replace(/<\/nav>/,`${desktop}</nav>`);
  const mobile=`<a class="mobile-language-switch" href="${itRoute}" lang="it" hreflang="it-IT" aria-label="Switch to the Italian version"><span aria-hidden="true">🌐</span>Italiano</a>`;
  if(html.includes('mobile-menu-panel')&&!html.includes('mobile-language-switch')) html=html.replace(/(<details class="nav-dropdown mobile-menu">)/,`${mobile}$1`);
  if(html.includes('class="tool-actions"')&&!html.includes('tool-language-switch')) html=html.replace(/(<button class="about-trigger")/,`<a class="language-switch tool-language-switch" href="${itRoute}" lang="it" hreflang="it-IT" aria-label="Switch to the Italian version"><span aria-hidden="true">🌐</span>Italiano</a>$1`);
  return html;
}

function homePage(appJs,contentJsSource,feed){
  const site={innerHTML:""};
  const document={querySelector:s=>s==="#site"?site:null,querySelectorAll:()=>[],getElementById:()=>null,addEventListener(){}};
  const context={window:{location:{hostname:"prerender.invalid",search:""},LONDON_ADVANCED_CONFIG:{kofiUrl:KOFI_URL}},document,URL,URLSearchParams,Intl,Date,console};
  return import("node:vm").then(({default:vm})=>{vm.createContext(context);vm.runInContext(contentJsSource,context);const executable=appJs.replace(/\nrender\(\);\s*\nbindNewsletterForms\(\);\s*\nshowNewsletterStatus\(\);\s*$/,"\nwindow.__PRERENDER__={render,activeDigest,renderEventCard};");vm.runInContext(executable,context);context.window.__PRERENDER__.render();let main=site.innerHTML;const events=context.window.__PRERENDER__.activeDigest(feed,new Date(feed.generated_at));if(events.length){main=main.replace('<section id="eventi" class="events-section section-wrap" hidden>','<section id="eventi" class="events-section section-wrap">').replace('<div class="events-grid" data-events-feed aria-live="polite"></div>',`<div class="events-grid" data-events-feed aria-live="polite">${events.map(context.window.__PRERENDER__.renderEventCard).join("")}</div>`).replace(/(data-track="events:(?:menu|mobile)-highlights") hidden/g, "$1");}
    currentRoute="/it/";const schema={"@context":"https://schema.org","@graph":[{"@type":"WebSite","@id":`${origin}/it/#website`,url:`${origin}/it/`,name:"London Advanced",description:"Strumenti indipendenti, appunti e una guida insolita per scoprire Londra oltre l’ovvio.",inLanguage:"it-IT",publisher:{"@id":`${origin}/#organization`},author:{"@id":`${origin}/#paolo-pastorino`}},{"@type":"Organization","@id":`${origin}/#organization`,name:"London Advanced",url:`${origin}/`,founder:{"@id":`${origin}/#paolo-pastorino`}},{"@type":"Person","@id":`${origin}/#paolo-pastorino`,name:"Paolo Pastorino",jobTitle:"Fondatore ed editor"}]};return `${head({route:"/it/",enRoute:"/",title:"London Advanced — Londra oltre l’ovvio",description:"Strumenti indipendenti, appunti e una guida insolita per scoprire Londra oltre l’ovvio.",schema})}<link rel="stylesheet" href="/styles.css?v=20261020-2"></head><body><div id="site" data-kofi-url="${KOFI_URL}">${main}</div><script src="/it/content.js"></script><script src="/it/app.js"></script></body></html>`;});
}

export async function buildItalian(){
  const feed=JSON.parse(await readFile(path.join(dist,"data/events.json"),"utf8"));
  const enApp=await readFile(path.join(dist,"app.js"),"utf8");
  const enEvents=await readFile(path.join(dist,"events/events.js"),"utf8");
  const itContent=contentJs(); const itApp=transformAppJs(enApp); const itEvents=transformEventsJs(enEvents);
  const files=new Map([["it/content.js",itContent],["it/app.js",itApp],["it/tool-page.js",await readFile(path.join(root,"scripts/italian-tool-page.js"),"utf8")],["it/eventi/events.js",itEvents],["it/chi-sono/index.html",aboutPage()],["it/metodologia/index.html",methodologyPage()],["it/eventi/index.html",eventsPage(feed)]]);
  for(const t of tools.filter(tool => !tool.native)) files.set(`${t.route.replace(/^\//,"")}index.html`,toolPage(t));
  files.set("it/index.html",await homePage(itApp,itContent,feed));
  for(const [relative,data] of files){const target=path.join(dist,relative);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,localizeItalianNavigation(data),"utf8");}
  for(const [enRoute,itRoute] of Object.entries(routes)){const file=enRoute==="/"?path.join(dist,"index.html"):path.join(dist,enRoute.replace(/^\//,""),"index.html");const html=await readFile(file,"utf8");await writeFile(file,injectEnglishPair(html,enRoute,itRoute),"utf8");}
  console.log(`Built ${files.size} Italian portal assets and paired ${Object.keys(routes).length} English routes.`);
}

const direct=process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url));
if(direct) await buildItalian();
