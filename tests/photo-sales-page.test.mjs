import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

test("the bilingual photography campaign links to accurate Payhip offers", async () => {
  const [homepage, italianHomepage, english, italian, css, sitemap] = await Promise.all([
    readFile("dist/index.html", "utf8"),
    readFile("dist/it/index.html", "utf8"),
    readFile("dist/photos/index.html", "utf8"),
    readFile("dist/it/fotografie/index.html", "utf8"),
    readFile("dist/photos/photos.css", "utf8"),
    readFile("dist/sitemap.xml", "utf8")
  ]);

  for (const [page, markers] of [
    [homepage, ['class="photo-promo"', 'href="/photos/"', "£24.99"]],
    [italianHomepage, ['class="photo-promo"', 'href="/it/fotografie/"', "£24,99"]],
    [english, ['href="https://payhip.com/b/RLU0q"', 'href="https://payhip.com/TheOtherLondon"', "24 JPEG files", "Digital files only"]],
    [italian, ['href="https://payhip.com/b/RLU0q"', 'href="https://payhip.com/TheOtherLondon"', "24 file JPEG", "Solo file digitali"]]
  ]) for (const marker of markers) assert.ok(page.includes(marker), `page is missing ${marker}`);

  assert.ok(english.includes('hreflang="it-IT" href="https://www.londonadvanced.com/it/fotografie/"'));
  assert.ok(italian.includes('hreflang="en-GB" href="https://www.londonadvanced.com/photos/"'));
  assert.ok(sitemap.includes("https://www.londonadvanced.com/photos/"));
  assert.ok(sitemap.includes("https://www.londonadvanced.com/it/fotografie/"));
  assert.ok(css.includes("@media (max-width: 600px)"));
  assert.match(css, /height:\s*auto\s*!important/);
  assert.ok(css.includes("aspect-ratio: 1075 / 796"));
  await access("dist/photos/photos.css");
});
