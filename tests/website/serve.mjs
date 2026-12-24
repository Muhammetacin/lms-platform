// Kleine bestandsserver voor de gebouwde website (website/out), alleen voor de tests.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const directory = join(import.meta.dirname, "../../website/out");
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain" };

createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  const file = path.endsWith("/") ? `${path}index.html` : path;
  try {
    const body = await readFile(join(directory, file));
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(await readFile(join(directory, "404.html")).catch(() => "Niet gevonden"));
  }
}).listen(Number(process.env.PORT ?? 3301), "127.0.0.1");
