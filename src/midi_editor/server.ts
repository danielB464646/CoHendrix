import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SAMPLES } from "./src/samples.ts";
import { SOUND_ASSETS } from "./src/sounds.ts";

const root = new URL("./", import.meta.url);
export function createEditorServer() {
  const routes = new Map([
    ["/", ["index.html", "text/html"]], ["/src/style.css", ["src/style.css", "text/css"]],
    ...["main", "model", "midi", "audio", "samples", "showcase", "sounds"].map(name => [`/src/${name}.ts`, [`src/${name}.ts`, "text/javascript"]]),
    ["/sounds/CREDITS.md", ["public/sounds/CREDITS.md", "text/plain"]],
    ["/sounds/manifest.json", ["public/sounds/manifest.json", "application/json"]],
    ...SOUND_ASSETS.map(asset => [asset.path, [`public${asset.path}`, asset.path.endsWith(".mp3") ? "audio/mpeg" : "audio/wav"]]),
    ...SAMPLES.flatMap(sample => ["project", "bass", "piano", "guitar", "drums"].map(instrument => [
      `/samples/${sample.id}/${instrument}.mid`, [`public/samples/${sample.id}/${instrument}.mid`, "audio/midi"],
    ])),
  ]);
  return createServer((req, res) => {
    void (async () => {
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "")) { res.writeHead(403); res.end("Localhost only"); return; }
      if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); res.end("Method not allowed"); return; }
      const resource = routes.get(new URL(req.url ?? "/", "http://localhost").pathname);
      if (!resource) { res.writeHead(404); res.end("Not found"); return; }
      const url = new URL(resource[0]!, root), bytes = await readFile(url);
      const content = url.pathname.endsWith(".ts") ? stripTypeScriptTypes(bytes.toString("utf8"), { mode: "strip", sourceUrl: url.href }) : bytes;
      res.writeHead(200, {
        "Content-Type": resource[1]!.startsWith("audio/") ? resource[1]! : `${resource[1]}; charset=utf-8`,
        "Cache-Control": resource[1] === "audio/mpeg" || resource[1] === "audio/wav" ? "public, max-age=86400" : "no-store",
        ...(resource[1] === "audio/midi" ? { "Content-Disposition": `attachment; filename="${url.pathname.split("/").slice(-2).join("-")}"` } : {}),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'",
      });
      res.end(req.method === "HEAD" ? undefined : content);
    })().catch((error: unknown) => {
      console.error("Editor request failed:", error);
      if (!res.headersSent) res.writeHead(500);
      res.end("Editor request failed; check the terminal.");
    });
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 5174);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT must be 1024-65535.");
  const server = createEditorServer();
  server.on("error", error => { console.error(error); process.exitCode = 1; });
  server.listen(port, "127.0.0.1", () => console.log(`CoHendrix MIDI Workspace: http://127.0.0.1:${port}`));
}
