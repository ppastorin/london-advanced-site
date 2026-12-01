import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { escapeHtml, footer, navigation, pageHead } from "./build-journal.mjs";
import { talksPages, talksPhotos, talksUpdated } from "./talks-content.mjs";

const origin = "https://www.londonadvanced.com";
const dist = path.resolve("dist");
const photoDirectory = "/assets/talks";
const credit = "Paolo Pastorino";

function photoUrl(photo, width = photo.width) {
  return `${photoDirectory}/${photo.id}-${width}.webp`;
}

function figure(index, page) {
  const photo = talksPhotos[index];
  const hero = index === 0;
  const source = hero
    ? `srcset="${photoUrl(photo, 480)} 480w, ${photoUrl(photo)} 960w" sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1230px) 42vw, 510px" fetchpriority="high"`
    : 'loading="lazy" decoding="async"';
  return `<figure class="talks-photo${hero ? " talks-photo-hero" : ""}">
    <img src="${photoUrl(photo)}" width="${photo.width}" height="${photo.height}" alt="${escapeHtml(page.photoAlts[index])}" ${source}>
    <figcaption>© ${credit}</figcaption>
  </figure>`;
}

function render(locale, page) {
  const alternateRoute = talksPages[locale === "en" ? "it" : "en"].route;
  const lang = locale === "it" ? "it-IT" : "en-GB";
  const canonical = `${origin}${page.route}`;
  const image = `${origin}${photoUrl(talksPhotos[0])}`;
  const head = pageHead({
    locale, route: page.route, alternateRoute, title: `${page.title} | London Advanced`,
    description: page.description, image, imageAlt: page.photoAlts[0], stylesheets: ["/press.css", "/talks.css"],
    schema: {
      "@context": "https://schema.org", "@type": "WebPage", "@id": `${canonical}#webpage`,
      url: canonical, name: page.title, description: page.description, inLanguage: lang,
      dateModified: talksUpdated, primaryImageOfPage: { "@type": "ImageObject", url: image },
      isPartOf: { "@id": `${origin}/#website` }
    }
  });
  const mailto = `mailto:info@londonadvanced.com?subject=${encodeURIComponent(page.subject)}`;
  const cta = `<a class="press-button" href="${mailto}">${escapeHtml(page.cta)}</a>`;
  const guide = `<a href="${page.guidePath}"><em>The Other London</em></a>`;
  const options = page.options.map((option, index) => `<article class="talks-option">
    <div class="talks-option-copy">
      <h3>${escapeHtml(option.title)}</h3>
      <p>${escapeHtml(option.description)}</p>
      <dl>
        <div><dt>${escapeHtml(page.audience)}</dt><dd>${escapeHtml(option.audience)}</dd></div>
        <div><dt>${escapeHtml(page.format)}</dt><dd>${escapeHtml(option.format)}</dd></div>
        <div><dt>${escapeHtml(page.topics)}</dt><dd>${escapeHtml(option.topics)}</dd></div>
      </dl>${option.linkLabel ? `
      <p><a href="https://www.photoswithout.com/">${escapeHtml(option.linkLabel)}</a></p>` : ""}
    </div>
    ${figure(index + 1, page)}
  </article>`).join("\n");
  return `${head}<body class="talks-page">
  ${navigation(locale, "talks", alternateRoute)}
  <main>
    <section class="talks-hero">
      <div class="press-shell talks-hero-grid">
        <div>
          <h1>${escapeHtml(page.title)}</h1>
          <p class="talks-heading">${escapeHtml(page.heading)}</p>
          <p>${escapeHtml(page.intro).replace("{guide}", guide)}</p>
          ${cta}
        </div>
        ${figure(0, page)}
      </div>
    </section>
    <section class="press-shell talks-options">
      <h2>${escapeHtml(page.optionsHeading)}</h2>
      ${options}
    </section>
    <section class="talks-enquiry">
      <div class="press-shell talks-details">
        <h2>${escapeHtml(page.practicalTitle)}</h2>
        <div><p>${escapeHtml(page.practical)}</p><p>${escapeHtml(page.enquiry)}</p>${cta}</div>
      </div>
    </section>
    <section class="press-shell talks-details">
      <h2>${escapeHtml(page.cooperationTitle)}</h2>
      <p>${escapeHtml(page.cooperation)}</p>
    </section>
    <section class="press-shell talks-details talks-bio">
      <h2>Paolo Pastorino</h2>
      <div>
        <p>${escapeHtml(page.bio)}</p>
        <ul class="talks-related">
          <li>${guide}</li>
          <li><a href="${page.journalPath}">Journal</a></li>
          <li><a href="${page.itinerariesPath}">${escapeHtml(page.itinerariesLabel)}</a></li>
          <li><a href="${page.pressPath}">${escapeHtml(page.pressLabel)}</a></li>
        </ul>
        ${cta}
      </div>
    </section>
  </main>
  ${footer(locale)}
  </body></html>`;
}

export async function buildTalks() {
  await mkdir(path.join(dist, photoDirectory), { recursive: true });
  for (const [index, photo] of talksPhotos.entries()) {
    const input = path.join("assets", "journal", photo.file);
    const sizes = index === 0 ? [[480, 360], [photo.width, photo.height]] : [[photo.width, photo.height]];
    for (const [width, height] of sizes) {
      await sharp(input).resize(width, height, { position: index === 2 ? "north" : "centre" })
        .webp({ quality: 79 }).toFile(path.join(dist, photoUrl(photo, width)));
    }
  }
  for (const [locale, page] of Object.entries(talksPages)) {
    const directory = path.join(dist, page.route);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, "index.html"), render(locale, page));
  }
}
