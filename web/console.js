import { selection, sortedHosts, states, value } from "./view.mjs";

const roster = document.querySelector("#roster");
const panel = document.querySelector("#detail");
const sort = document.querySelector("#sort");
let hosts = [];
let descending = true;
let selected = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function badge(state) {
  return el("span", "badge " + state, states[state]);
}

function rosterView() {
  const buttons = sortedHosts(hosts, descending).map(host => {
    const b = el("button", "host");
    b.type = "button";
    b.dataset.id = host.id;
    b.setAttribute("aria-pressed", String(selected === host.id));
    const first = el("span", "row");
    first.append(el("strong", "", host.name), el("span", "temp", value(host.gpuC, " °C")));
    b.append(first, el("span", "role", host.role), badge(host.state));
    b.addEventListener("click", () => choose(host));
    return b;
  });
  roster.replaceChildren(...buttons);
}

async function json(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error("Request failed");
  return res.json();
}

function metric(title, number, unit, caption) {
  const box = el("div", "metric");
  box.append(el("dt", "", title), el("dd", number === null ? "missing" : "", value(number, unit)),
    el("dd", "caption", caption));
  return box;
}

function metrics(readings) {
  const grid = el("dl", "metrics");
  grid.append(metric("GPU temperature", readings.gpuC, " °C", "Peak in window"),
    metric("Intake temperature", readings.intakeC, " °C", "Peak in window"),
    metric("CPU use", readings.cpuPct, "%", "Mean in window"),
    metric("GPU use", readings.gpuPct, "%", "Mean in window"));
  return grid;
}

function sampleTable(sample) {
  const table = el("table", "frames");
  const caption = el("caption", "", "Sample frames");
  const thead = table.createTHead();
  const head = thead.insertRow();
  for (const name of ["Offset", "GPU temperature", "CPU", "GPU use", "Intake"]) {
    const th = el("th", "", name); th.scope = "col"; head.append(th);
  }
  table.prepend(caption);
  const body = table.createTBody();
  for (const frame of sample.frames) {
    const tr = body.insertRow();
    tr.insertCell().append(el("span", "offset", frame.ms + " ms"));
    const temp = tr.insertCell();
    const wrap = el("div", "thermal-cell");
    if (frame.gpuC !== null) {
      const bar = el("meter", frame.gpuC >= sample.alertC ? "hot" : "");
      bar.min = -40; bar.max = 160; bar.value = frame.gpuC; bar.setAttribute("aria-hidden", "true");
      wrap.append(bar);
    }
    wrap.append(el("span", "", value(frame.gpuC, " °C"))); temp.append(wrap);
    for (const [v, unit] of [[frame.cpuPct,"%"], [frame.gpuPct,"%"], [frame.intakeC," °C"]]) {
      const td = tr.insertCell(); td.textContent = value(v, unit);
      if (v === null) td.className = "na";
    }
  }
  const scroll = el("div", "table-scroll"); scroll.append(table);
  return scroll;
}

function detail(host, phase, sample) {
  const title = el("div", "title-row");
  title.append(el("h2", "", host.name), badge(phase === "offline" ? "disconnected" : sample?.state ?? "unknown"));
  const content = [title, el("p", "muted subtitle", host.role)];
  if (phase === "offline") {
    content.push(el("div", "callout", "Host disconnected. No sample was requested."),
      metrics({ gpuC: null, intakeC: null, cpuPct: null, gpuPct: null }));
    const past = host.lastObservation;
    if (past) content.push(el("h3", "", "Last known observation"),
      el("p", "muted", `GPU temperature was ${past.gpuC} °C, ${past.ageMinutes} minutes before the inventory snapshot.`));
  } else if (phase === "loading") {
    content.push(el("p", "callout", "Reading sample…"));
  } else {
    const button = el("button", "resample", phase === "error" ? "Retry sample" : "Replay sample");
    button.type = "button"; button.addEventListener("click", () => choose(host));
    if (phase === "error") {
      content.push(el("p", "callout", "The sample could not be read."), button);
    } else {
      const bar = el("div", "sample-info");
      bar.append(el("span", "", `${sample.windowMs.toLocaleString("en-US")} ms window · ${sample.frames.length} frames`), button);
      content.push(bar, metrics(sample.readings));
      if (sample.state === "overheating") {
        content.push(el("p", "warning", `GPU reached ${sample.readings.gpuC} °C. The demo alert threshold is ${sample.alertC} °C.`));
      }
      content.push(sampleTable(sample));
    }
  }
  panel.replaceChildren(...content);
  document.querySelector("#updates").textContent = host.name + ": " + phase;
}

const show = selection(id => json("/api/hosts/" + encodeURIComponent(id) + "/sample"), detail);
function choose(host) {
  selected = host.id;
  for (const b of roster.children) b.setAttribute("aria-pressed", String(b.dataset.id === selected));
  show(host);
}

sort.addEventListener("click", () => {
  descending = !descending;
  sort.textContent = "GPU °C " + (descending ? "↓" : "↑");
  sort.setAttribute("aria-label", "Sort GPU temperature, " + (descending ? "coolest" : "hottest") + " first");
  rosterView();
});

try {
  const inventory = await json("/api/hosts");
  hosts = inventory.hosts;
  const hot = hosts.filter(h => h.state === "overheating").length;
  const down = hosts.filter(h => !h.connected).length;
  document.querySelector("#summary").textContent = `${hosts.length} workstations · ${hot} thermal alert · ${down} disconnected`;
  rosterView();
  sort.disabled = false;
} catch {
  document.querySelector("#summary").textContent = "Inventory unavailable. Reload to try again.";
}
