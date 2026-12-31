import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createDemo } from "../demo.mjs";
import { inspect } from "../telemetry.mjs";

test("frontend assets, inventory and on-demand API work over loopback", async t => {
  let reads = 0;
  const server = createDemo(host => inspect(host, source => { reads++; return source.frames; }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const origin = "http://127.0.0.1:" + server.address().port;
  const get = path => fetch(origin + path);
  for (const path of ["/", "/console.js", "/view.mjs", "/style.css"]) assert.equal((await get(path)).status, 200);
  const inventory = await (await get("/api/hosts")).json();
  assert.equal(inventory.hosts.length, 3);
  assert.equal(reads, 0);
  assert.equal((await (await get("/api/hosts/render-bay/sample")).json()).readings.gpuC, 94);
  assert.equal((await (await get("/api/hosts/bindery/sample")).json()).sampled, false);
  assert.equal(reads, 1);
  assert.equal((await get("/api/hosts/missing/sample")).status, 404);
  assert.equal((await fetch(origin + "/api/hosts/render-bay/sample", { method: "POST" })).status, 405);
  assert.equal(reads, 1);
});
