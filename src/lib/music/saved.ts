import { readFile } from "node:fs/promises";
import { join } from "node:path";
export async function savedMusic<T>(file: string): Promise<T | null> {
  if (file !== "manifest.json" && !/^datasets\/[a-f0-9]{24}\.json$/.test(file)) return null;
  try { return JSON.parse(await readFile(join(process.cwd(), "public/music", file), "utf8")) as T; } catch { return null; }
}
