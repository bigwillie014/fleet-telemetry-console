# Fleet Telemetry Console

A read-only dashboard for three fictional workstations in a print shop. Open a host to replay a one-second sample and inspect the readings behind its thermal status. A measured 0% stays visible, missing sensors show **Unavailable**, and disconnected hosts keep their last observation separate.

![Render bay's bounded sample shows five frames, a 94 °C peak and an unavailable intake sensor.](docs/render-bay.png)

## Run locally

Run this command from the repository root with Node.js 20 or newer.

```sh
node demo.mjs
```

Open the loopback URL printed in the terminal. All data and browser assets are included. The app uses Node's standard library, vanilla JavaScript, and local JSON fixtures. Press Ctrl+C to stop.

## Inspect the three hosts

| Host | What to check |
| --- | --- |
| **Render bay** | The inventory snapshot shows 91 °C. Open the host to see the five frames in its detailed sample. GPU temperature peaks at **94 °C** at 750 ms. Intake temperature is **Unavailable**. |
| **Proof press** | GPU temperature peaks at **48 °C**. Every frame records **0% GPU use**, so the card shows a measured zero. |
| **Bindery** | Opening the disconnected workstation skips the sample request. All four current readings are unavailable. A separate historical note shows **52 °C**, recorded 18 minutes before the inventory snapshot. |

Select the temperature sort control to switch directions. Unknown values stay at the bottom. **Replay sample** on a connected host reads the same deterministic fixture again.

## How the sample works

The inventory endpoint reads a stored overview. Selecting a connected host makes one detail request. The sample reader examines at most eight source frames and accepts integer offsets from 0 through 1,000 ms, inclusive. Temperatures use the peak of valid observations. Utilization uses their rounded mean. With no valid observations for a metric, the API returns JSON `null`. The example GPU alert starts at 85 °C.

Render bay's fixture includes a sixth frame at 1,250 ms with a higher GPU temperature and an intake reading. Both fall outside the window. Switching hosts while a request is in flight gives the new selection precedence when the earlier response arrives.

## Verify

```sh
node --test
```

The tests cover on-demand reads, time and frame limits, genuine zero and missing values, historical data on disconnect, temperature sorting, stale responses, retry after a read failure, and the read-only HTTP routes.

[Fixtures](fixtures.json) · [Sampling rules](telemetry.mjs) · [Selection and sorting](web/view.mjs) · [Tests](tests/telemetry.test.mjs)
