# Scorecard Backend (Spring Boot)

A standalone cricket scorecard API. Lets an admin manually score a match ball-by-ball through four phases (Upcoming → Toss → Live → Completed) and exposes a public read API for consumers (like a fantasy app).

Self-contained: own auth, own MongoDB, own port. No external dependencies on other services.

## Tech

- Java 17, Spring Boot 3.2.5
- Spring Web + Security (stateless JWT)
- Spring Data MongoDB
- jjwt 0.12.5, BCrypt, Lombok

## Run

```bash
# 1. Mongo (local)
docker run -d -p 27017:27017 --name mongo mongo:7

# 2. Backend
cd scorecard-backend
mvn spring-boot:run
```

Comes up on `http://localhost:8081/api`. First boot seeds an admin user with credentials from env (defaults: `admin / admin123`).

## Env vars

| Variable          | Default                                  | Purpose            |
|-------------------|------------------------------------------|--------------------|
| `MONGO_URI`       | `mongodb://localhost:27017/scorecard`    | Single Mongo URI   |
| `JWT_SECRET`      | (base64 placeholder)                     | HS256 base64 key   |
| `ADMIN_USERNAME`  | `admin`                                  | Seeded admin login |
| `ADMIN_PASSWORD`  | `admin123`                               | Seeded admin pwd   |

## API map

All under `/api`. Send JWT as `Authorization: Bearer <token>`.

### Auth (public)
| Method | Path        | Notes                          |
|--------|-------------|--------------------------------|
| POST   | `/auth/login` | `{username, password}` → JWT |

### Catalog (admin)
| Method | Path                       | Notes                                    |
|--------|----------------------------|------------------------------------------|
| GET    | `/admin/teams`             | List teams                               |
| POST   | `/admin/teams`             | `{name, shortName, country, logoUrl}`    |
| PUT    | `/admin/teams/{id}`        |                                          |
| DELETE | `/admin/teams/{id}`        | Also removes the squad                   |
| GET    | `/admin/squads/{teamId}`   | Returns the team's current squad         |
| POST   | `/admin/squads`            | Upsert — `{teamId, players: [...]}`      |
| GET    | `/admin/tournaments`       |                                          |
| POST   | `/admin/tournaments`       | `{name, shortName, startDate, endDate}`  |

### Matches (admin)
| Method | Path                                       | Notes                                                                 |
|--------|--------------------------------------------|-----------------------------------------------------------------------|
| GET    | `/admin/matches?status=…`                  | List, optionally filtered                                             |
| GET    | `/admin/matches/{id}`                      |                                                                       |
| POST   | `/admin/matches`                           | Create — `{format, oversPerInnings, teamAId, teamBId, venue, startsAt, tournamentId?}` |
| PUT    | `/admin/matches/{id}`                      | Edit venue / startsAt / tournament (UPCOMING only)                    |
| DELETE | `/admin/matches/{id}`                      | UPCOMING only                                                         |
| POST   | `/admin/matches/{id}/toss`                 | `{winnerTeamId, decision: BAT|BOWL}`                                  |
| POST   | `/admin/matches/{id}/playing-xi`           | `{teamId, playerIds: [11]}`                                           |
| POST   | `/admin/matches/{id}/start`                | UPCOMING/TOSS → LIVE                                                  |
| POST   | `/admin/matches/{id}/bowler`               | `{playerId}` — must call before each over                             |
| POST   | `/admin/matches/{id}/batter`               | `{playerId}` — after each fall of wicket                              |
| POST   | `/admin/matches/{id}/ball`                 | `{runsOffBat, extraType, extraRuns, wicket?}`                         |
| POST   | `/admin/matches/{id}/undo`                 | Pop last ball                                                         |
| POST   | `/admin/matches/{id}/abandon`              | `{reason}`                                                            |
| POST   | `/admin/matches/{id}/announcements`        | `{message}`                                                           |
| POST   | `/admin/matches/{id}/target`               | `{target}` — for rain-affected matches                                |

### Public (no auth)
| Method | Path                          | Notes                                |
|--------|-------------------------------|--------------------------------------|
| GET    | `/public/health`              |                                      |
| GET    | `/public/matches?status=…`    | What fantasy app / consumers call    |
| GET    | `/public/matches/{id}`        | Full live scorecard                  |

## Match phases

```
UPCOMING ─ create, set venue/time/tournament/teams
   ↓ (admin clicks "Move to toss")
TOSS ──── record winner + decision, lock playing XI for both sides
   ↓ (admin clicks "Start" — or scheduler does it at startsAt)
LIVE ──── ball-by-ball scoring (the meat of the system)
   ↓ (chase complete | innings 2 ends | 15 min after last ball)
COMPLETED — read-only summary
```

Any phase can be force-flipped to **ABANDONED** by the admin with an explicit reason and confirmation.

## How a ball is recorded

The `LiveScoringService` handles all cricket rules:

- Wide / no-ball: `legal=false`, doesn't count toward the 6-ball over (an "extra O" appears in the over strip). 1 run automatic; any boundary added on top.
- Bye / leg-bye: `legal=true`, runs go to extras, batter doesn't get credit.
- Strike rotation: odd batter-runs swap strike; end-of-over swaps strike.
- Wicket: batter marked out, fall of wicket recorded, crease slot vacant; admin must call `/batter` to send in the next.
- End of over: 6 legal balls closes the over; admin must call `/bowler` for the next (same bowler can't bowl two in a row).
- Innings end: all-out or overs done; second innings auto-starts.
- Match end: chase complete → COMPLETED; else after 15 min of no new ball → auto-COMPLETED.

## Hardening to-dos

- Replace plain BCrypt admin auth with proper user management
- Rate-limit `/auth/login`
- Add ETag/If-None-Match to `/public/matches/{id}` so consumers can poll cheaply
- WebSocket push for live updates instead of polling
