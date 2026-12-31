// All reads are deterministic replays of fictional host observations.
export const windowMs = 1000;
export const maxFrames = 8;
export const alertC = 85;

function reading(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

export function thermalState(connected, gpuC) {
  if (!connected) return "disconnected";
  if (gpuC === null) return "unknown";
  return gpuC >= alertC ? "overheating" : "within-range";
}

export function overview(hosts) {
  return hosts.map(({ id, name, role, connected, inventoryGpuC, lastObservation }) => {
    const gpuC = connected ? reading(inventoryGpuC, -40, 160) : null;
    return { id, name, role, connected, gpuC, state: thermalState(connected, gpuC),
      lastObservation: lastObservation ?? null };
  });
}

function summarize(frames, key, peak = false) {
  const values = frames.map(frame => frame[key]).filter(value => value !== null);
  if (values.length === 0) return null;
  if (peak) return Math.max(...values);
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

export function inspect(host, readFrames = item => item.frames) {
  const frames = [];
  if (host.connected) {
    // One source read. Never inspect frames past the row cap or outside the time window.
    const source = readFrames(host);
    for (let i = 0; i < Math.min(source.length, maxFrames); i++) {
      const row = source[i];
      if (!Number.isInteger(row.ms) || row.ms < 0 || row.ms > windowMs) continue;
      frames.push({ ms: row.ms, cpuPct: reading(row.cpuPct, 0, 100), gpuPct: reading(row.gpuPct, 0, 100),
        gpuC: reading(row.gpuC, -40, 160), intakeC: reading(row.intakeC, -40, 160) });
    }
    frames.sort((a, b) => a.ms - b.ms);
  }
  const readings = { gpuC: summarize(frames, "gpuC", true), intakeC: summarize(frames, "intakeC", true),
    cpuPct: summarize(frames, "cpuPct"), gpuPct: summarize(frames, "gpuPct") };
  return { host: host.id, sampled: host.connected, windowMs, alertC, frames, readings,
    state: thermalState(host.connected, readings.gpuC), lastObservation: host.lastObservation ?? null };
}
