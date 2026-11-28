import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Turbopack's CSS worker exits before connecting on Windows. The supported
// Webpack build preserves the same static export and React navigation behavior.
const cli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const args = [cli, "build", ...(process.platform === "win32" ? ["--webpack"] : [])];
const result = spawnSync(process.execPath, args, { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
