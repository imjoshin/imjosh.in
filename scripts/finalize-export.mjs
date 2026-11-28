import { copyFile, readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

// Next.js currently leaves Windows path separators in nested RSC segment names.
// Publish the flat filenames its browser router requests, just as Linux builds do.
const root = resolve("out");
async function flattenSegments(directory, destination) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await flattenSegments(path, destination);
    else {
      const filename = relative(destination, path).replaceAll(/[\\/]/g, ".");
      await copyFile(path, join(destination, filename));
    }
  }
}

async function normalize(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(directory, entry.name);
    if (entry.name.startsWith("__next.")) await flattenSegments(path, directory);
    else if (entry.name !== "_next") await normalize(path);
  }
}

// The hybrid Next.js runtime handles RSC requests itself. Keep normalization
// available for static exports without touching a stale out/ during runtime builds.
const { config } = JSON.parse(await readFile(".next/required-server-files.json", "utf8"));
if (config.output === "export") await normalize(root);
