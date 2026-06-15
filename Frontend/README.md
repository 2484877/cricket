# Cover Drive — Frontend (React + Vite)

The user + admin frontend for the fantasy cricket platform. Talks to the Spring Boot backend at `/api`.

## Quick start

```bash
# 1. Install
npm install

# 2. Make sure the backend is running on http://localhost:8080
#    (see ../fantasy-cricket-backend/README.md)

# 3. Start the dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api/*` to the Spring Boot backend on `:8080` automatically (configured in `vite.config.js`).

Default admin login (seeded by backend on first boot):
- username: `admin`
- password: `admin123`

## Project structure

```
src/
├── api/                axios client + endpoint wrappers (one function per backend route)
├── components/         Navbar, AdGutter, Shell, route guards, modal, rewarded-ad
├── context/            AuthContext (JWT in localStorage), ToastContext
├── pages/
│   ├── Landing.jsx     /
│   ├── Login.jsx       /login
│   ├── Signup.jsx      /signup
│   ├── user/           Authenticated user pages
│   └── admin/          AdminLayout + 6 admin pages
├── styles/global.css   All styling — premium dark green/black, CSS vars only
├── utils/format.js     Money, date, relative-time helpers
├── App.jsx             Router
└── main.jsx            React entry, wraps with providers
```

## Theme

Premium dark green/black, no Tailwind. All design tokens live as CSS variables in `src/styles/global.css`:

- **Surfaces**: `--ink-0` through `--ink-5` (near-black to dark grey-green)
- **Brand**: `--emerald-500` (`#1FAA59`) primary, `--emerald-700` darker, plus 50/200/400/600/900 stops
- **Gold accent**: `--gold` (`#E8C26B`) — reserved for money / winnings / leaderboard top-3
- **Crimson**: `--crimson` for danger states & live match dot
- **Fonts**: Fraunces (display serif), Manrope (body), JetBrains Mono (numbers)
- **Texture**: subtle SVG film grain via `body::before` so flat surfaces feel alive

Rebrand by editing the `:root` block in global.css — everything else picks up automatically.

## Layout: ad gutters

Per the product spec, every page reserves left + right gutters for Google AdSense:

```
[ad-gutter] [── main content (max 1180px) ──] [ad-gutter]
```

- `<Shell>` provides this 3-column grid for all user pages
- Collapses to single column under 1100px (gutters hidden)
- Admin pages use a sidebar layout instead — they're an internal tool, no ads

To enable real ads:
1. Uncomment the AdSense `<script>` in `index.html` and set your `ca-pub-XXXXX` client id
2. Uncomment the `<ins class="adsbygoogle">` block in `src/components/AdGutter.jsx` and fill in real slot ids
3. For the rewarded-ad gate before joining a contest, replace the simulated countdown in `src/components/RewardedAdModal.jsx` with a Google IMA SDK call. On the SDK's `complete` event, call `onComplete()` — the rest of the flow (server token issue + join) already works.

## Backend integration

Every backend endpoint has a matching wrapper in `src/api/endpoints.js`. Examples:

```js
import { matchApi, contestApi, walletApi } from './api/endpoints';

await matchApi.list();
await contestApi.join({ contestId, teamId, adViewToken });
await walletApi.convert(500); // 500 coins → ₹5
```

JWT handling is automatic:
- On login/signup, token is stored in `localStorage.fc_token`
- The axios interceptor attaches `Authorization: Bearer …` on every request
- A 401 anywhere clears storage and bounces the user to `/login`

## Live updates

Polling every 30 seconds (matches backend scheduler cadence):
- `MatchDetail` polls `/api/scorecards/:matchId` while the match is LIVE
- `MatchDetail` polls top-10 leaderboard for each contest on the page
- `ContestLeaderboard` page polls the full leaderboard

When you're ready for production, swap polling for SSE or WebSockets without touching the components — only the hooks inside need to change.

## Contest-join flow (with ad gate)

1. User clicks "Join contest" → `RewardedAdModal` opens
2. 6-second simulated countdown (replace with IMA SDK in prod)
3. On complete: `POST /api/contests/:id/ad-token` → backend issues a 5-minute single-use token
4. User picks which fantasy team to enter
5. `POST /api/contests/join` with `{contestId, teamId, adViewToken}`
6. Backend verifies the token via `AdViewTokenService.verifyAndConsume()` and creates the entry

If you skip step 3, the join is rejected — matching the production-side contract.

## Production build

```bash
npm run build      # outputs to dist/
npm run preview    # serve dist/ locally
```

Deploy `dist/` to any static host. Configure your reverse proxy so `/api/*` reaches the Spring Boot backend.

## What's not included (deliberately)

- No state management library (Redux/Zustand). With React context + per-page fetch this app doesn't need it; add later if state grows.
- No internationalization. Currency is hard-coded to INR; rupee strings live in `utils/format.js` if you need to swap.
- No service worker / PWA. Add later for offline match-card caching.
- No analytics. Drop in your provider of choice in `main.jsx`.
