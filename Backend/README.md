# Fantasy Cricket Backend (Spring Boot)

A complete Spring Boot 3 backend for a fantasy cricket app with user + admin roles, JWT auth, dual MongoDB clusters, a 30-second cricket scorecard poller, automatic prize distribution, dual-currency wallet (real money + game coins), withdrawal review, and an ad-watch gate before joining contests.

---

## Tech stack

- **Java 17**, **Spring Boot 3.2.5**
- **Spring Web** + **Spring Security** (stateless JWT)
- **Spring Data MongoDB** — two clusters wired up (app + scorecards)
- **Spring WebFlux WebClient** — calling the external cricket API
- **Spring `@Scheduled`** — every 30s scorecard poll
- **jjwt 0.12.5**, **Lombok**, **BCrypt**

## Project layout

```
src/main/java/com/fantasy/cricket
├── FantasyCricketApplication.java
├── config/        ScorecardMongoConfig, SecurityConfig, WebClientConfig, DataInitializer
├── controller/    Auth, User, Match, Team, Contest, Wallet, Withdrawal, Scorecard,
│                  Public, Admin, AdminMatch, AdminPlayer
├── dto/           Auth, Match, Team, Contest, Wallet, Admin
├── exception/     ApiException, GlobalExceptionHandler
├── model/         User, Wallet, Match, CricketPlayer, FantasyTeam, Contest,
│                  ContestEntry, WithdrawalRequest, WalletTransaction, Scorecard
├── repository/    Mongo repos for all of the above (+ hand-rolled ScorecardRepository
│                  for the secondary cluster)
├── scheduler/     ScorecardScheduler (30s poll)
├── security/      JwtService, JwtAuthFilter, AuthPrincipal
├── service/       AuthService, UserService, MatchService, FantasyTeamService,
│                  ContestService, ContestScoringService, FantasyPointsCalculator,
│                  PrizeDistributionService, WalletService, WithdrawalService,
│                  ScorecardService, CricketApiClient, AdViewTokenService
└── util/          SecurityUtils
```

---

## Required env vars (or override in application.yml)

| Variable           | Default                                         | Purpose                          |
|--------------------|-------------------------------------------------|----------------------------------|
| `MONGO_APP_URI`    | `mongodb://localhost:27017/fantasy_cricket`     | Primary cluster                  |
| `MONGO_SCORE_URI`  | `mongodb://localhost:27017/fantasy_scorecards`  | Scorecard cluster (separate)     |
| `JWT_SECRET`       | (base64 placeholder)                            | Must be a base64-encoded HS256 key in prod |
| `CRICKET_API_KEY`  | `YOUR_CRICAPI_KEY_HERE`                         | Get free at https://cricapi.com/ |
| `ADMIN_USERNAME`   | `admin`                                         | Seeded on first boot             |
| `ADMIN_PASSWORD`   | `admin123`                                      | **Change in prod**               |

## Run

```bash
# Start MongoDB (single instance, both DBs land in it locally)
docker run -d -p 27017:27017 --name mongo mongo:7

# In a separate terminal, in two real prod clusters you'd point
# MONGO_APP_URI and MONGO_SCORE_URI at different replica sets.

mvn spring-boot:run
```

The app comes up on `http://localhost:8080/api`. First boot seeds an admin (`admin / admin123`).

---

## API reference

All paths prefixed with `/api`. Send JWT as `Authorization: Bearer <token>`.

### Public
| Method | Path                  | Notes                                      |
|--------|-----------------------|--------------------------------------------|
| POST   | `/auth/signup`        | `{username, email, password, phone}`       |
| POST   | `/auth/login`         | `{usernameOrEmail, password}` -> JWT       |
| POST   | `/auth/logout`        | No-op (stateless JWT — drop token client-side) |
| GET    | `/public/health`      |                                            |

### User
| Method | Path                              | Notes                                       |
|--------|-----------------------------------|---------------------------------------------|
| GET    | `/users/me`                       | Current profile                             |
| DELETE | `/users/me`                       | Soft-delete the account                     |
| GET    | `/matches`                        | List visible matches                        |
| GET    | `/matches/{id}`                   | Match details + squad                       |
| POST   | `/teams`                          | Create 11-player team (before match starts) |
| PUT    | `/teams/{id}`                     | Edit team (before match starts)             |
| GET    | `/teams?matchId={}`               | Caller's teams for a match                  |
| GET    | `/contests?matchId={}`            | Contests for a match                        |
| POST   | `/contests/{id}/ad-token`         | **Step 1** of join — issued only after ad SDK confirms |
| POST   | `/contests/join`                  | **Step 2** of join — `{contestId, teamId, adViewToken}` |
| GET    | `/contests/{id}/leaderboard`      | Sorted by points desc                       |
| GET    | `/contests/me`                    | All my entries                              |
| GET    | `/scorecards/{matchId}`           | Cached from secondary cluster               |
| GET    | `/wallet`                         | `{realMoney, gameCoins}`                    |
| GET    | `/wallet/transactions`            | Wallet ledger                               |
| POST   | `/wallet/convert`                 | `{gameCoins}` — 100 coins = ₹1              |
| POST   | `/withdrawals`                    | `{amount, payoutMethod, payoutDestination}` |
| GET    | `/withdrawals`                    | My requests                                 |

### Admin (`ROLE_ADMIN` required)
| Method | Path                                  | Notes                                           |
|--------|---------------------------------------|-------------------------------------------------|
| POST   | `/admin/matches`                      | Create match (with squad)                       |
| PUT    | `/admin/matches/{id}`                 | Update match                                    |
| DELETE | `/admin/matches/{id}`                 |                                                 |
| GET    | `/admin/players`                      | List cricket players                            |
| POST   | `/admin/players`                      | Add player                                      |
| PUT    | `/admin/players/{id}`                 |                                                 |
| DELETE | `/admin/players/{id}`                 |                                                 |
| POST   | `/admin/contests`                     | Create contest                                  |
| POST   | `/admin/contests/{id}/distribute`     | Force prize distribution (auto by default)      |
| GET    | `/admin/users`                        | List all users                                  |
| POST   | `/admin/users/{id}/status`            | `{status: ACTIVE|SUSPENDED|DELETED, reason}`    |
| POST   | `/admin/users/{id}/grant-admin`       | Promote                                         |
| GET    | `/admin/withdrawals/pending`          | Queue                                           |
| POST   | `/admin/withdrawals/{id}/review`      | `{decision: APPROVE|MARK_PAID|REJECT, note}`    |

---

## How the moving pieces fit together

### Scorecard pipeline (every 30s)

```
ScorecardScheduler  ──polls──►  CricketApiClient ──► CricAPI
        │                                                │
        ▼                                                ▼
ScorecardRepository (scorecard cluster) ◄────────  Scorecard mapping
        │
        ▼
ContestScoringService → recompute team points (captain 2x, VC 1.5x)
        │
        ▼
ContestEntry.points updated → leaderboard sorted via Mongo index
        │
        ▼
When match status flips to COMPLETED →
        PrizeDistributionService.distribute() per contest
```

### Prize distribution rule (from spec)

Per **1000 participants** in a contest:

| Tier | Slots | Total INR pool | Each gets    |
|------|-------|----------------|--------------|
| 1    | 50    | ₹450           | ₹9.00        |
| 2    | 50    | ₹225           | ₹4.50        |
| 3    | 100   | ₹100           | ₹1.00        |
| Rest | 800   | —              | 10 game coins |

For contests with N != 1000 participants, slot counts and pool rupees both scale by `N/1000`, so the math is consistent at any scale. All winnings are credited via `WalletService` (which writes a `WalletTransaction` audit row).

### Ad-gate before joining (revenue model)

1. Frontend ad SDK (AdSense / IMA) plays an ad. On `complete` event:
2. Frontend → `POST /contests/{id}/ad-token` → receives a single-use token (5-min TTL).
3. Frontend → `POST /contests/join` with `{contestId, teamId, adViewToken}`.
4. `AdViewTokenService.verifyAndConsume()` rejects missing/expired/mismatched tokens.

In production replace the in-memory `AdViewTokenService` store with Redis.

### Wallet

Two balances per user, stored embedded on the `User` document for fast reads:
- `realMoney` (`BigDecimal`, INR)
- `gameCoins` (`long`)

Every change goes through `WalletService` which writes an audit row to `wallet_transactions`. Convert via `POST /wallet/convert` at the rate from config (100 coins = ₹1 by default).

### Withdrawals

When a user files a withdrawal, the amount is **immediately debited** from their real-money balance (prevents double-spend). Admin then APPROVE → MARK_PAID, or REJECT (auto-refunds). All state changes are logged.

---

## Production hardening checklist

These are intentionally left as TODOs to keep this build focused:

- Replace in-memory `AdViewTokenService` with Redis
- Move `JWT_SECRET` and `CRICKET_API_KEY` to a secret manager
- Add a logout token blacklist (Redis with TTL = remaining JWT lifetime)
- Switch BigDecimal storage in Mongo to use `BigDecimalToDecimal128Converter` for full precision
- Tighten CORS origins (`SecurityConfig.corsConfigurationSource()`)
- Rate-limit `/auth/login`, `/auth/signup`, `/withdrawals` (e.g. Bucket4j)
- Add per-contest LOCKED transition at match start (currently relies on `requireBeforeStart`)
- KYC + violation-detection plug-in points for withdrawal review
- Replace MongoDB Atlas free tier with paid replica set for both clusters

---

## Next steps for the rest of the system

This delivers the backend. To complete your stack you still need:

1. **React frontend** — login/signup, match list, team builder, contest list, live leaderboard, wallet, withdrawal, admin dashboards. Layout with left/right padded ad slots as you described.
2. **AdSense integration** — page-level slots in the gutters; rewarded interstitial via Google IMA before contest join.
3. **A scorecard provider that fits your budget** — CricAPI is wired here; alternatives include Cricbuzz unofficial APIs (terms-restricted), SportRadar, RoanuzCricket.
