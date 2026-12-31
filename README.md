# CENTCOM · Threat COP Military UX

Authenticated threat COP for geopolitical, infrastructure, public-health, weather, cybersecurity, transportation, energy, and economic events.

**Not** an emergency alerting system, clinical decision-support tool, or authoritative government intelligence source.

Inspired by the interaction model of [WorldMonitor](https://github.com/koala73/worldmonitor) only — no AGPL source, branding, or assets are reused.

## Stack

- Next.js App Router + TypeScript
- Convex (schema, queries, mutations, crons, realtime)
- Clerk authentication
- Tailwind CSS (dark operational theme)
- Vercel-ready (`next build`). Vercel does **not** deploy Convex functions or schema. After backend changes, run `npx convex deploy` against the production Convex deployment.

## Quick start

```bash
npm install
cp .env.local.example .env.local
# Fill Clerk keys; claim app on first run if using Clerk keyless
npm run dev
```

Then:

1. Open the app and complete Clerk setup if prompted.
2. Create a Clerk JWT template named **`convex`** and set `CLERK_JWT_ISSUER_DOMAIN` on the Convex deployment.
3. Sign in — the first load seeds **clearly labeled demo data** via the synthetic provider.

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Convex + Next dev |
| `npm run build` | Production Next build (does not deploy Convex) |
| `npm run test` | Unit tests (Vitest) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Routes

| Route | Access |
|-------|--------|
| `/` | Public landing or authenticated dashboard |
| `/event/[eventId]` | Authenticated event detail |
| `/bookmarks` | Current user bookmarks |
| `/settings` | Private filter preferences |

## Live OSINT picture

The COP map already plots public ADS-B aircraft and AIS vessels. Analysts can also:

- Toggle **Public cams** to see curated NPS / USGS / NOAA listings plus OpenStreetMap `tourism=webcam` cameras in the current viewport. Optional Windy listings load when `WINDY_WEBCAMS_API_KEY` is set on Convex.
- Click the map or a contact, then drag the **Sun / shadow** hour to estimate sun azimuth, elevation, and shadow direction. This is an estimate, not a forensic clock.
- Compare **Esri World Imagery Wayback** releases for the selected place across years, or switch the basemap to a Wayback year.
- Switch the COP to **Globe** for a live orthographic Earth that plots the same aircraft, ships, and public cameras. Drag to rotate; click a marker or the disk to inspect. **Leaflet map** returns to the existing 2D COP.
- Scrub or replay the **Ops timeline** to tie aircraft, ships, public cameras, quakes, fires, and news to the same place and minute. The map jumps to that moment.
- **Draw area** to save a watch box. The COP alerts when a public track, fire, or event enters it.
- **Enable audio** after a click, then **Mute** / volume persist in this browser. Distinct Web Audio tones cover launch detected, high-severity watch-box alerts, and a lower system tone. Nothing plays on page load. Live watch-box entries raise the high-severity tone. Launch Library upcoming listings are schedule data, not a detected launch.
- **Preview / drill** walks a clearly labeled simulated launch-detected scenario on the banner, map, watch-box list, and ops timeline. Stop preview to clear it. Preview never writes Convex tracks or watch boxes.

Public cameras only. No covert capture, private feeds, or credential bypass.

## X OSINT account feeds

Track specific X handles (e.g. `@OSINTtechnical`) and build tailored channels:

1. Create an X developer app and copy the **Bearer Token**
2. On the Convex deployment:  
   `npx convex env set X_BEARER_TOKEN "YOUR_BEARER_TOKEN"`
3. In the dashboard **X OSINT** tab: seed defaults or add `@handles` + channel (e.g. `ukraine`, `iran`, `global`)
4. Keep the dashboard open while signed in: X pulls **once shortly after open**, then every **30 minutes** while the tab is active.  
   - **No X polling when the app is closed** (not a server cron).  
   - **Pull now** still forces an immediate refresh (rate-limited).

Posts are ranked by a simple **signal score** (military/conflict keywords + theater names) and filterable by channel / account. This uses the official X API — not scraping.

## Security notes

- Private Convex functions require Clerk identity; preferences/bookmarks are owner-scoped.
- Ingestion mutations are internal or rate-limited; secrets never use `NEXT_PUBLIC_*`.
- Summaries render as text; source links must be `https:`.
- CSP and security headers are set in `next.config.ts`.
- `X_BEARER_TOKEN` is server-side only (Convex env).

## Release gates

1. PRD approved  
2. Tickets approved  
3. Implementation complete  
4. Automated tests passing  
5. Security review complete  
6. Preview deployment verified  
7. Production deployment **explicitly approved**  
8. Production deployment verified  

Do not treat a green Vercel build as verified production behavior. Confirm the production Convex deployment includes the functions and schema the frontend calls (`npx convex deploy`).

## License / product boundary

Prototype for MSWlab.ai. Demo data must remain labeled. Generated summaries are never verified facts.
