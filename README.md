# Clearwater Basin

A cozy-but-urgent top-down lake & wetland restoration game built with **React 19**, **TypeScript**, **HTML5 Canvas 2D**, **Vite**, and **Cloudflare Workers Static Assets**.

## Phase 1 Playable MVP
- **Handcrafted Lake Basin:** Weathered timber Recycling Dock & Boathouse, cattail reed patches, mossy rocks, lily pads, and an active eastern storm drain outfall.
- **Tactile Boat Controls:** `WASD` / Arrow keys (or click/drag steering) with wake trails, reed drag, battery drain/recharge, and **cargo weight slowdown**.
- **Two Core Pollution Loops:**
  - **Floating Trash** (plastics, metals, driftwood debris) — scooped with the bow skimmer net.
  - **Iridescent Oil Slicks** — contained and slurped by holding `SPACE` / `SHIFT` with the Boom & Oil Vacuum Pump.
- **Upgrade & Restoration Loop:** Return to the Recycling Dock (`E`) to convert collected waste into **Eco-Credits**, upgrade Cargo Hold, Motor, Skimmer Net, Vacuum Pump, and Battery Bank, and purchase the **Outfall Bio-Filter** to permanently halt storm-drain runoff.
- **Visible Payoff:** Water shifts in real time from murky olive-slate to clear emerald-teal, revealing riverbed pebbles, blooming lily pads, and returning fish shadows.

## Development

```bash
npm install
npm run dev      # Start local Vite dev server
npm test         # Run Vitest simulation tests
npm run lint     # Lint with oxlint
npm run build    # Type-check & build production bundle
npm run deploy   # Build & deploy to Cloudflare Workers
```
