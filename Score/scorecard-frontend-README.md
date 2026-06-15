# Scorecard Admin Frontend

React admin UI for the scorecard backend. Lets you create teams/squads/tournaments and run a match through its four phases — including a click-pad to score ball-by-ball.

## Quick start

```bash
npm install

# Backend must be running on http://localhost:8081 first
npm run dev
```

Open http://localhost:5173 (or whatever Vite reports — configured for 5174). Log in with `admin / admin123` (or whatever was seeded by the backend).

## Project layout

```
src/
├── api/             axios client + endpoints wrapper
├── components/      Shell (sidebar layout), UI primitives, RouteGuards
├── context/         AuthContext, ToastContext
├── pages/
│   ├── Login.jsx
│   ├── MatchesList.jsx      ← home
│   ├── MatchDetail.jsx      ← phase router + shared header
│   ├── Teams.jsx            ← teams + squad editor
│   ├── Tournaments.jsx
│   └── match/
│       ├── PhaseSetup.jsx   ← UPCOMING view
│       ├── PhaseToss.jsx    ← TOSS view (toss + playing XI)
│       ├── PhaseLive.jsx    ← LIVE scorer (click-pad)
│       └── PhaseDone.jsx    ← COMPLETED / ABANDONED view
├── styles/global.css
├── utils/format.js
├── App.jsx
└── main.jsx
```

## Theme

Light-mode "control room" — slate/white with red accents. Intentionally different from the fantasy app's dark green theme so you can tell at a glance which app you're in.

Tokens live in `:root` of `global.css`:

- `--surface-0..4` from white to slate-200
- `--text-0..3` from near-black to slate-400
- `--hot` (#dc2626) is the single accent — used for primary buttons, live indicators, the wicket button
- `--green` for success, `--amber` for warnings, `--blue` for boundaries

## How a typical match goes

1. **Catalog setup (once)**: create both teams, then click **Squad** on each team and add ≥11 players with names, roles, batting/bowling styles, captain/wicket-keeper flags. Optionally create a tournament.

2. **Create the match**: home page → **+ New match**. Pick two teams, format, overs, start time. Open the match.

3. **Phase 1 — UPCOMING**: review details. Click "Move to toss phase" when ready.

4. **Phase 2 — TOSS**: record toss winner + decision. Lock the 11 playing XI for each team. Click "Start match".

5. **Phase 3 — LIVE** (the main act):
   - On opening, you're prompted to pick the opening bowler.
   - The click-pad has 0,1,2,3,4,5,6,W for runs/wicket, plus WD/NB/B/LB for extras.
   - Strike rotates automatically on odd runs and at the end of each over.
   - When a wicket falls, a wicket modal pops up (dismissal type, fielder, bowler are pre-filled where possible). After it's recorded you're prompted to pick the next batter.
   - The current over strip at the top shows what just happened: `1 4 W wd 2 • —`.
   - Undo last ball is one click away.
   - Post announcements (rain delay, etc.) from the header.

6. **Phase 4 — COMPLETED**: full printable scorecard. The match auto-completes when the chase finishes, or 15 minutes after the last ball.

## Talking to the backend

All API calls go through `/api/*` which Vite proxies to `http://localhost:8081` in development. The proxy is configured in `vite.config.js`. JWT is attached automatically on every request by `api/client.js`.

For production builds, set up your reverse proxy / CDN so `/api/*` reaches the backend.
