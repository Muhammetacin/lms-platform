/**
 * https voor de browsertests, met een testcertificaat dat bij elke start opnieuw wordt gemaakt.
 * Nodig omdat Safari op http geen Secure-cookies bewaart en alles naar https omzet
 * (upgrade-insecure-requests); Chrome maakt voor 127.0.0.1 een uitzondering.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = Number(process.env.BROWSERS_PROXY_PORT);
const upstreamPort = Number(process.env.BROWSERS_UPSTREAM_PORT);
if (!port || !upstreamPort) throw new Error("BROWSERS_PROXY_PORT and BROWSERS_UPSTREAM_PORT are required.");

const directory = mkdtempSync(join(tmpdir(), "kademe-browsers-"));
const keyFile = join(directory, "key.pem");
const certificateFile = join(directory, "cert.pem");
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=127.0.0.1",
  "-keyout", keyFile, "-out", certificateFile], { stdio: "ignore" });
const credentials = { key: readFileSync(keyFile), cert: readFileSync(certificateFile) };
rmSync(directory, { recursive: true });

createServer(credentials, (incoming, outgoing) => {
  const upstream = request({
    hostname: "127.0.0.1",
    port: upstreamPort,
    method: incoming.method,
    path: incoming.url,
    headers: {
      ...incoming.headers,
      "x-forwarded-for": incoming.socket.remoteAddress,
      "x-forwarded-host": `127.0.0.1:${port}`,
      "x-forwarded-port": String(port),
      "x-forwarded-proto": "https",
    },
  }, (result) => {
    outgoing.writeHead(result.statusCode, result.headers);
    result.pipe(outgoing);
  });
  upstream.on("error", () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end();
  });
  outgoing.on("close", () => upstream.destroy());
  incoming.pipe(upstream);
}).listen(port, "127.0.0.1");
