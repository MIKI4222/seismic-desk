# Seismic Desk

Seismic Desk helps incident review teams turn published earthquake records into reproducible review decisions. The public catalog can change as USGS revises an epicenter or magnitude. Seismic Desk lets reviewers apply a minimum magnitude, geographic region, origin cutoff, checkpoint age and measured stability window to a finalized observation. Exported decisions carry the complete policy and checkpoint for handoff or later review.

## Try the application

1. Open [Live catalog](https://seismic-desk.vercel.app/catalog). Filter recent USGS M4.5+ events by time, magnitude, place and review status. Open an event from the table or select an epicenter on the map.
2. Open the [Kamchatka reference](https://seismic-desk.vercel.app/review?event=us6000qw60). Select **Evaluate on GenLayer**. The default M7.5 Northwest Pacific policy returns `trigger_eligible` while the checkpoint is fresh. A minimum of M9.0 returns `below_threshold`. At M7.5, selecting Southeast Asia returns `outside_region`.
3. Export the JSON decision. It contains the contract address, sequence, observation, policy parameters, and evaluation time. If the checkpoint has expired, the contract returns `stale` until another observation finalizes.
4. To submit an observation, connect a funded Studio Dev wallet, estimate the fee, and confirm the write in your wallet. [Activity](https://seismic-desk.vercel.app/activity) tracks pending, consensus, final execution and cancellation. After a successful finalization, the event page reloads the checkpoint.

## Deployment and source

The frontend uses **GenLayer Studio Dev**, chain ID `61997`, and contract [`0xD1C3A1dBFcbc85446d8B090E34bC0C4516AC9220`](https://explorer-studio-next.genlayer.com/address/0xD1C3A1dBFcbc85446d8B090E34bC0C4516AC9220). The deployed Python source is in [`contracts/usgs_event_gate.py`](contracts/usgs_event_gate.py). See the [standalone contract repository](https://github.com/MIKI4222/usgs-event-gate) for contract-level tests and interface details.

The deployment and both Kamchatka writes were made with wallet `0x15E7BefCf18D10563b1f4f5416C7163e879D9e19` in Full Consensus. The first finalized checkpoint returned `awaiting_stability`, then the second was eligible under the reference policy. [Deployment receipt](https://explorer-studio-next.genlayer.com/tx/0x71db4db13da72d2df65388ab756c9b8db523efdd25930c26762e1b904fb3e8bd) · [First observation](https://explorer-studio-next.genlayer.com/tx/0xfa0c2c86be8fd74bfc5cc46464b1dfa64661410faa11ca71031acde474157961) · [Second observation](https://explorer-studio-next.genlayer.com/tx/0xbc38f4a344266af97faaa3936148131fe28df9e71398fa09f28e7307d4a8ed90)

Catalog discovery reads live [USGS GeoJSON feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php). The review workflow reads finalized `get_checkpoint` and `event_gate` results. It requests a fee quote and signs `observe` through the connected wallet. The browser stores submitted hashes so they can be followed after a refresh. GenLayer validators independently retrieve the USGS event and compare the normalized preferred solution.

The basemap uses public-domain 1:110m land polygons from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/). The app serves the polygon coordinates locally. It is intended for catalog triage and review queues. Official agencies and operators remain responsible for public alerts and operational decisions.

## Run locally

Use Node.js 22.12 or newer.

```shell
npm ci
npm test
npm run build
npm run dev
node scripts/live-smoke.mjs
```

The live smoke test reads the USGS feed, the deployed contract, and the three finalized receipts. It does not send a transaction. Vercel uses the Vite preset and the root directory. No environment variables are needed.
