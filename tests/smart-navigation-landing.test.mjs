import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderSmartNavigationLanding } from "../scripts/smart-navigation-landing.mjs";

const pages = [
  ["en", "home/smart-navigation/index.html", "Smart Navigation", "Make the journey part of the visit", "Find worthwhile detours between where you are and where you are going.", "About"],
  ["it", "it/strumenti/navigazione-intelligente/index.html", "Navigazione intelligente", "Trasforma il tragitto in una scoperta", "Trova deviazioni interessanti tra il punto di partenza e la destinazione.", "Info"]
];
for (const [locale, file, title, tagline, description, about] of pages) {
  test(`Smart Navigation keeps its visible title, description and About in ${locale} after pre-rendering`, async () => {
    const html = await readFile(new URL(`../dist/${file}`, import.meta.url), "utf8");
    const intro = html.match(/<header class="smart-navigation-intro">([\s\S]*?)<\/header>/)?.[1];
    assert.ok(intro, "Missing visible tool masthead");
    assert.ok(intro.includes(`<h1>${title}</h1>`));
    assert.ok(intro.includes(`<span>${tagline}</span>`));
    assert.ok(intro.includes(`<p>${description}</p>`));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    const dialogId = html.match(/<dialog class="about-panel" id="([^"]+)"/)?.[1];
    assert.ok(dialogId);
    assert.ok(intro.includes(`aria-controls="${dialogId}">${about}</button>`));
    assert.match(html, /<div class="smart-navigation-frame">[\s\S]*?<iframe class="tool-frame" id="tool-frame"/);
    assert.match(html, /<header class="site-nav">/);
    assert.ok(html.includes('data-tool-about'));
    assert.equal(renderSmartNavigationLanding(html, locale, dialogId), html, "Repeated builds must not remove or duplicate the masthead");
  });
}
test("Smart Navigation reserves a separate row for its visible masthead above the iframe", async () => {
  const css = await readFile(new URL("../dist/tool-page.css", import.meta.url), "utf8");
  assert.match(css, /\[data-tool-id="smart-navigation"\] \.tool-stage\s*\{[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\)/);
  assert.match(css, /\.smart-navigation-frame\s*\{[^}]*min-height:\s*0/);
});
