import { strict as assert } from "node:assert";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { publicationRevision, writePublicationRevision } from "../scripts/music-publication-revision.mjs";

test("publication revision tracks model and publisher additions, changes, and removals", async () => {
  const root = await mkdtemp(join(tmpdir(), "music-revision-"));
  try {
    for (const dir of ["scripts/music", "src/lib/music", "content"]) await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, "scripts/music/publish.ts"), "publisher");
    await writeFile(join(root, "src/lib/music/types.ts"), "model");
    await writeFile(join(root, "content/artist_genres.json"), "{}");
    const initial = await writePublicationRevision(root);
    assert.equal(await publicationRevision(root), initial);
    await writeFile(join(root, "src/lib/music/types.ts"), "changed model");
    const model = await publicationRevision(root);
    assert.notEqual(model, initial);
    await writeFile(join(root, "scripts/music/new-dataset.ts"), "dataset");
    const added = await publicationRevision(root);
    assert.notEqual(added, model);
    await rm(join(root, "scripts/music/new-dataset.ts"));
    assert.equal(await publicationRevision(root), model);
    await writeFile(join(root, "content/artist_genres.json"), '{"Artist":[]}');
    assert.notEqual(await publicationRevision(root), model);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
