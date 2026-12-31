import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { alertC, inspect, overview } from "./telemetry.mjs";

const hosts = JSON.parse(await readFile(new URL("./fixtures.json", import.meta.url), "utf8"));
const assets = new Map();
for (const [path, file, type] of [
  ["/", "index.html", "text/html"], ["/style.css", "style.css", "text/css"],
  ["/console.js", "console.js", "text/javascript"], ["/view.mjs", "view.mjs", "text/javascript"]
]) {
  assets.set(path, { body: await readFile(new URL("./web/" + file, import.meta.url)), type });
}

export function createDemo(sample = inspect) {
  return createServer((req, res) => {
    function send(status, type, body) {
      res.writeHead(status, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'" });
      res.end(body);
    }
    if (req.method !== "GET") return send(405, "text/plain", "Read-only demo");
    const route = req.url.split("?")[0];
    const asset = assets.get(route);
    if (asset) return send(200, asset.type, asset.body);
    if (route === "/api/hosts") return send(200, "application/json", JSON.stringify({ alertC, hosts: overview(hosts) }));
    const match = /^\/api\/hosts\/([a-z-]+)\/sample$/.exec(route);
    const host = match && hosts.find(item => item.id === match[1]);
    if (host) return send(200, "application/json", JSON.stringify(sample(host)));
    send(404, "text/plain", "Not found");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createDemo();
  server.on("error", error => { console.error(error.message); process.exitCode = 1; });
  server.listen(0, "127.0.0.1", () => console.log("Open http://127.0.0.1:" + server.address().port));
}
