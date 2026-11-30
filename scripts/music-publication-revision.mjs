import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const generated = "scripts/music/publication-revision.generated.json";

// File names and contents both matter; exclude the output to avoid a hash loop.
export async function publicationRevision(base = root) {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(join(base, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && path !== generated) files.push(path);
    }
  }
  await walk("scripts/music");
  await walk("src/lib/music");
  files.push("content/artist_genres.json");
  const hash = createHash("sha256");
  for (const path of files.sort()) {
    const bytes = await readFile(join(base, path));
    hash.update(`${path.length}:${path}:${bytes.length}:`);
    hash.update(bytes);
  }
  return hash.digest("hex");
}

export async function writePublicationRevision(base = root) {
  const revision = await publicationRevision(base);
  await writeFile(join(base, generated), `${JSON.stringify({ revision })}\n`);
  return revision;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writePublicationRevision();
}
