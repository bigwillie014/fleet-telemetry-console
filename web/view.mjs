export const states = {
  "within-range": "Within range", overheating: "Overheating", disconnected: "Disconnected", unknown: "Unknown"
};

export function sortedHosts(hosts, descending) {
  return [...hosts].sort((a, b) => {
    if (a.gpuC === null && b.gpuC !== null) return 1;
    if (b.gpuC === null && a.gpuC !== null) return -1;
    const delta = a.gpuC === null ? 0 : a.gpuC - b.gpuC;
    return (descending ? -delta : delta) || a.name.localeCompare(b.name);
  });
}

export function value(number, unit) {
  return number === null ? "Unavailable" : String(number) + unit;
}

// A slow response for the previous selection must never replace the selected host.
export function selection(load, display) {
  let serial = 0;
  return async host => {
    const request = ++serial;
    if (!host.connected) {
      display(host, "offline");
      return;
    }
    display(host, "loading");
    try {
      const sample = await load(host.id);
      if (request === serial) display(host, "sample", sample);
    } catch {
      if (request === serial) display(host, "error");
    }
  };
}
