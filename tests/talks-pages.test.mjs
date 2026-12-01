import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import { parseSitemap } from "../scripts/build-sitemap.mjs";
import { talksPages, talksPhotos, talksUpdated } from "../scripts/talks-content.mjs";

const origin = "https://www.londonadvanced.com";
const sitemap = parseSitemap(await readFile("dist/sitemap.xml", "utf8"));

for (const [locale, page] of Object.entries(talksPages)) {
  test(`the ${locale} talks page is discoverable and provides direct enquiries`, async () => {
    const alternate = talksPages[locale === "en" ? "it" : "en"];
    const [html, press, search] = await Promise.all([
      readFile(`dist${page.route}index.html`, "utf8"),
      readFile(`dist${page.pressPath}index.html`, "utf8"),
      readFile(`dist/data/search-index.${locale}.json`, "utf8").then(JSON.parse)
    ]);
    assert.ok(html.includes(`rel="canonical" href="${origin}${page.route}"`));
    const alternateLang = locale === "en" ? "it-IT" : "en-GB";
    assert.ok(html.includes(`hreflang="${alternateLang}" href="${origin}${alternate.route}"`));
    assert.ok(html.includes(`class="language-switch" href="${alternate.route}"`));
    assert.ok(html.includes(`href="${page.pressPath}"`));
    assert.match(press.match(/<main>[\s\S]*?<\/main>/)?.[0] || "", new RegExp(`href="${page.route}"`));
    assert.match(press.match(/<footer>[\s\S]*?<\/footer>/)?.[0] || "", new RegExp(`href="${page.route}"`));
    assert.equal([...html.matchAll(/<article class="talks-option">/g)].length, 3);
    const mailLinks = [...html.matchAll(/href="mailto:info@londonadvanced.com\?subject=([^"]+)"/g)];
    assert.equal(mailLinks.length, 3);
    for (const [, subject] of mailLinks) assert.equal(decodeURIComponent(subject), page.subject);
    assert.match(html, /src="\/analytics\.js" defer/);
    assert.doesNotMatch(html, /<form\b|"@type":"Event"/);
    const sitemapEntry = sitemap.find(entry => entry.loc === origin + page.route);
    assert.equal(sitemapEntry?.lastmod, talksUpdated);
    assert.ok(sitemapEntry.alternates.some(item => item.hreflang === alternateLang && item.href === origin + alternate.route));
    assert.equal(search.records.find(item => item.url === page.route)?.title, page.title);
  });
}

test("talks images use correctly sized WebP derivatives of the Journal originals", async () => {
  for (const { id, width, height } of talksPhotos) {
    const { format, width: actualWidth, height: actualHeight } = await sharp(`dist/assets/talks/${id}-${width}.webp`).metadata();
    assert.equal(format, "webp");
    assert.deepEqual([actualWidth, actualHeight], [width, height]);
  }
});

test("both languages expose the talks link alongside Press in desktop and mobile menus", async () => {
  for (const [locale, page] of Object.entries(talksPages)) {
    const home = locale === "it" ? "dist/it/index.html" : "dist/index.html";
    const talks = `dist${page.route}index.html`;
    for (const file of [home, talks]) {
      const html = await readFile(file, "utf8");
      for (const [panel, end] of [["project-menu-panel", "</nav>"], ["mobile-menu-panel", "</header>"]]) {
        const start = html.indexOf(`<div class="nav-menu-panel ${panel}">`);
        assert.ok(start >= 0, `${file} is missing ${panel}`);
        const menu = html.slice(start, html.indexOf(end, start));
        const press = menu.indexOf(`href="${page.pressPath}"`);
        const link = menu.indexOf(`href="${page.route}"`);
        assert.ok(press >= 0 && link > press, `${file} ${panel} should link to Talks after Press`);
        assert.equal(link, menu.lastIndexOf(`href="${page.route}"`));
        if (file === talks) assert.ok(menu.includes(`href="${page.route}" aria-current="page"`));
      }
    }
  }
});
