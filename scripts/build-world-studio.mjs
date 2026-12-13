import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const directory = "studio/world-cuisines";

export async function buildWorldStudio({ preview = false, output = "dist" } = {}) {
  const destination = path.join(output, directory);
  if (!preview) {
    await rm(destination, { recursive: true, force: true });
    return;
  }
  await mkdir(destination, { recursive: true });
  const studioIndex = path.join(output, "studio/index.html");
  const studio = await readFile(studioIndex, "utf8");
  const next = studio.replace(/<a class="studio-media-link studio-day-trips-link"[^>]*>[\s\S]*?<\/a>/,
    '$&\n  <a class="studio-media-link" href="/studio/world-cuisines/">Moderate World Cuisines</a>');
  if (next !== studio && !studio.includes('href="/studio/world-cuisines/"')) await writeFile(studioIndex, next);
  await Promise.all(["index.html", "studio.css", "studio.mjs"].map(file =>
    copyFile(path.join(directory, file), path.join(destination, file))));
}
