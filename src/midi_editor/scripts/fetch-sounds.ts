import { mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { SOUND_ASSETS } from "../src/sounds.ts";

const root = fileURLToPath(new URL("../public/sounds/", import.meta.url));
await mkdir(root, { recursive: true });
const hashes: { file: string; source: string; bytes: number; sha256: string; license: string }[] = [];
for (const asset of SOUND_ASSETS) {
  const file = asset.path.split("/").at(-1)!;
  const path = join(root, file);
  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await readFile(path)); }
  catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
    const response = await fetch(asset.url, { signal: AbortSignal.timeout(60000), redirect: "error" });
    if (!response.ok) throw new Error(`Sound download failed: ${file}, HTTP ${response.status}. No alternate host or security bypass will be used.`);
    bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 1000 || bytes.length > 2_000_000) throw new Error(`Unexpected sound-file size: ${file}`);
    const head = new TextDecoder().decode(bytes.slice(0, 100));
    if (head.includes("<html") || (file.endsWith(".wav") && head.slice(0, 4) !== "RIFF")) throw new Error(`Not an expected audio asset: ${file}`);
    await writeFile(path, bytes, { flag: "wx" });
  }
  hashes.push({ file, source: asset.url, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), license: asset.license });
  console.log(`Ready: ${file} (${bytes.length} bytes)`);
}
await writeFile(join(root, "manifest.json"), JSON.stringify({ assets: hashes, changes: "Original compressed files retained. Runtime playback uses pitch shifting, level scaling, and note envelopes." }, null, 2));
console.log(`Bundled ${hashes.length} sound files, ${(hashes.reduce((sum, item) => sum + item.bytes, 0) / 1e6).toFixed(2)} MB.`);
