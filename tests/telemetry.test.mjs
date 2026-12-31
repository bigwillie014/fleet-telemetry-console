import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { alertC, inspect, maxFrames, overview, thermalState, windowMs } from "../telemetry.mjs";
import { selection, sortedHosts, value } from "../web/view.mjs";

const fixtures = JSON.parse(await readFile(new URL("../fixtures.json", import.meta.url), "utf8"));
const [press, bay, bindery] = fixtures;
const unreachableRead = () => { throw new Error("Unexpected sample request"); };

test("listing hosts reads only inventory and never promotes old temperatures", () => {
  const disconnected = { ...bindery, inventoryGpuC: 52 };
  const rows = overview([press, bay, disconnected].map(host => ({ ...host, get frames() { return unreachableRead(); } })));
  assert.deepEqual(rows.map(h => [h.state, h.gpuC]), [
    ["within-range", 48], ["overheating", 91], ["disconnected", null]
  ]);
  assert.equal(rows[2].lastObservation.gpuC, 52);
});

test("one source read yields a one-second window and excludes later frames", () => {
  let calls = 0;
  const sample = inspect(bay, host => { calls++; return host.frames; });
  assert.equal(calls, 1);
  assert.equal(sample.windowMs, 1000);
  assert.deepEqual(sample.frames.map(f => f.ms), [0, 250, 500, 750, 1000]);
  assert.equal(sample.state, "overheating");
  assert.deepEqual(sample.readings, { gpuC: 94, intakeC: null, cpuPct: 78, gpuPct: 94 });
});

test("the reader never examines a frame past the row cap", () => {
  const frames = Array.from({length: maxFrames}, (_, i) => ({ms: i, gpuC: 55}));
  Object.defineProperty(frames, maxFrames, { get: unreachableRead });
  assert.equal(inspect(bay, () => frames).frames.length, maxFrames);
});

test("zero utilization and unavailable sensors stay distinct all the way to display", () => {
  assert.equal(value(inspect(press).readings.gpuPct, "%"), "0%");
  assert.equal(value(inspect(bay).readings.intakeC, " °C"), "Unavailable");
});

test("disconnect skips the source and has no current readings, even when history exists", () => {
  const sample = inspect(bindery, unreachableRead);
  assert.equal(sample.sampled, false);
  assert.deepEqual(sample.frames, []);
  assert.deepEqual(Object.values(sample.readings), [null, null, null, null]);
  assert.deepEqual(sample.lastObservation, { ageMinutes: 18, gpuC: 52 });
});

test("bad measurements do not create a healthy zero or invalidate another metric", () => {
  const sample = inspect(press, () => [
    {ms: -1, gpuC: 42}, {ms: windowMs + 1, gpuC: 42},
    {ms: 0, gpuC: Infinity, cpuPct: 0, gpuPct: 201, intakeC: "25"},
    {ms: 400, gpuC: null, cpuPct: 100, gpuPct: 20, intakeC: -2}
  ]);
  assert.equal(sample.state, "unknown");
  assert.deepEqual(sample.readings, { gpuC: null, cpuPct: 50, gpuPct: 20, intakeC: -2 });
  assert.equal(thermalState(true, alertC), "overheating");
});

test("sort by temperature in either direction keeps unknown values last", () => {
  const rows = overview(fixtures);
  assert.deepEqual(sortedHosts(rows, true).map(h => h.id), [bay.id, press.id, bindery.id]);
  assert.deepEqual(sortedHosts(rows, false).map(h => h.id), [press.id, bay.id, bindery.id]);
  assert.deepEqual(rows.map(h => h.id), fixtures.map(h => h.id));
});

test("a slow sample cannot replace an offline host selected afterwards", async () => {
  let complete;
  const calls = [], renders = [];
  const select = selection(id => {
    calls.push(id);
    return new Promise(resolve => { complete = resolve; });
  }, (host, phase) => renders.push([host.id, phase]));
  const pending = select(bay);
  await select(bindery);
  complete(inspect(bay));
  await pending;
  assert.deepEqual(calls, [bay.id]);
  assert.deepEqual(renders, [[bay.id, "loading"], [bindery.id, "offline"]]);
});

test("reopening a reachable host permits a fresh attempt after a read failure", async () => {
  let count = 0;
  const phases = [];
  const select = selection(async () => {
    if (++count === 1) throw new Error("Fixture read failed");
    return inspect(press);
  }, (_, phase) => phases.push(phase));
  await select(press);
  await select(press);
  assert.deepEqual(phases, ["loading", "error", "loading", "sample"]);
});
