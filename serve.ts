// Local play server for TIDEBRIDGE VALE: serves the static game/ folder
// beside this file so the vale can be ridden in a desktop browser with
// `node serve.ts` (PORT env or --port to change the port). Development
// convenience only; the shipped game needs no server beyond static files.

import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = resolve(fileURLToPath(new URL("./game", import.meta.url)));
const portArg = process.argv.indexOf("--port");
const requested =
  portArg === -1 ? Number(process.env.PORT || 8080) : Number(process.argv[portArg + 1]);
const port =
  Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = createServer((request, response) => {
  const url = new URL(request.url || "/", "http://localhost");
  const wanted = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = normalize(join(gameRoot, wanted));
  if (filePath !== gameRoot && !filePath.startsWith(gameRoot + sep)) {
    response.writeHead(403).end("outside the vale");
    return;
  }
  let stat;
  try {
    stat = statSync(filePath);
  } catch {
    response.writeHead(404).end("no such landmark");
    return;
  }
  if (!stat.isFile()) {
    response.writeHead(404).end("no such landmark");
    return;
  }
  response.writeHead(200, {
    "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "no-store",
  });
  createReadStream(filePath).pipe(response);
});

server.listen(port, () => {
  console.log(`tidebridge-vale: riding at http://localhost:${port}/`);
});
