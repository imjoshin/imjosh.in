import { resolve } from "node:path";
import { preparePublicMusic } from "../../../scripts/music/prepare.ts";
import { blobStore, localStore, PUBLIC_STORE } from "../../../scripts/music/store.ts";
import { writePublicationRevision } from "../../../scripts/music-publication-revision.mjs";

// Netlify supplies read access to site-wide Blobs only to plugin processes.
// Finish the public snapshot here; the npm build then uses it entirely offline.
export async function onPreBuild({ utils }) {
  try {
    await writePublicationRevision();
    if (!process.env.NETLIFY_BLOBS_CONTEXT) throw new Error("Netlify did not supply the build plugin's Blobs context.");
    const result = await preparePublicMusic(localStore(resolve(".music/public")), {
      source: blobStore(PUBLIC_STORE),
      onProgress(completed, total) {
        if (completed % 500 === 0) console.log(`Prepared ${completed}/${total} public music datasets.`);
      },
    });
    console.log(result);
  } catch (error) {
    utils.build.failBuild("Unable to prepare the public music snapshot.", { error });
  }
}
