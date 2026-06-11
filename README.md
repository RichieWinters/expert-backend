# Expert Backend

A REST API for an **esports betting platform**. Users authenticate via passwordless email OTP, browse live and upcoming matches sourced from PandaScore, place bets using virtual currency, and track their standing on a global leaderboard. A background settlement job automatically resolves bets when matches conclude.

---

## Tech Stack

|                  |                                       |
| ---------------- | ------------------------------------- |
| **Runtime**      | Node.js, TypeScript 5.7               |
| **Framework**    | NestJS 11 (Express)                   |
| **Database**     | PostgreSQL via Prisma 7               |
| **Auth**         | Passwordless OTP + JWT (7-day expiry) |
| **Email**        | Resend                                |
| **File Storage** | Cloudinary                            |
| **Match Data**   | PandaScore API                        |
| **Docs**         | Swagger UI at `/api`                  |

---

## Features

- **Passwordless auth** — 6-digit OTP sent to email, no passwords stored
- **Match browsing** — upcoming and live esports matches across 10 games via PandaScore
- **Bet placement** — place bets on match winners with a 1.9× fixed multiplier
- **Bet history** — full record of past bets with match snapshots
- **Leaderboard** — ranked list of users by balance
- **Avatar uploads** — Cloudinary-backed profile pictures (400×400 face crop)
- **Admin panel** — user management, ban/unban, full bet log
- **Auto settlement** — background job polls PandaScore and settles or refunds bets

---

## Architecture

```
src/
├── auth/          # OTP generation, JWT issuance, Passport strategy, guards
├── user/          # Profile, onboarding, avatars, leaderboard, admin CRUD
├── matches/       # Public match schedule endpoints (proxies PandaScore)
├── panda-score/   # PandaScore HTTP client + data mappers
├── bet/           # Bet booking, history, settlement/refund logic
├── settlement/    # Background cron that polls and settles active bets
├── email/         # Resend OTP email delivery
└── prisma/        # Global Prisma client
```

**Database models:** `User`, `Bet`, `EmailOtp`

Match data is fetched live from PandaScore — only users, OTPs, and bets are persisted. Bets store a snapshot of match metadata at booking time so history never requires live API calls.

---

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database (e.g. a [Supabase](https://supabase.com) project)
- [PandaScore](https://pandascore.co) API token
- [Resend](https://resend.com) API key (optional in dev — OTP codes are logged to console)
- [Cloudinary](https://cloudinary.com) account (required for avatar uploads)

### Installation

```bash
npm install
```

### Environment Variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

| Variable                          | Required    | Description                                                         |
| --------------------------------- | ----------- | ------------------------------------------------------------------- |
| `DATABASE_URL`                    | Yes         | PostgreSQL connection string                                        |
| `JWT_SECRET`                      | Yes         | Secret used to sign JWT tokens                                      |
| `PANDASCORE_API_TOKEN`            | Yes         | PandaScore API authentication token                                 |
| `RESEND_API_KEY`                  | No          | Resend API key — OTP codes log to console if omitted                |
| `RESEND_FROM`                     | No          | Sender address (default: `Expert <onboarding@resend.dev>`)          |
| `CLOUDINARY_CLOUD_NAME`           | For avatars | Cloudinary cloud name                                               |
| `CLOUDINARY_API_KEY`              | For avatars | Cloudinary API key                                                  |
| `CLOUDINARY_API_SECRET`           | For avatars | Cloudinary API secret                                               |
| `PANDASCORE_BASE_URL`             | No          | Override PandaScore base URL (default: `https://api.pandascore.co`) |
| `PORT`                            | No          | Server port (default: `3000`)                                       |
| `SETTLEMENT_ENABLED`              | No          | Set to `"true"` to start the settlement cron                        |
| `SETTLEMENT_POLL_INTERVAL_MS`     | No          | How often to poll for settled matches (default: `60000`)            |
| `SETTLEMENT_MAX_CONCURRENT_PANDA` | No          | Max parallel PandaScore calls during settlement (default: `5`)      |

### Database Setup

Generate the Prisma client and run migrations:

```bash
npm run db:generate
npm run db:migrate
```

### Running the App

```bash
# Development (watch mode)
npm run start:dev

# Production
npm run build
npm run start:prod
```

The API will be available at `http://localhost:3000`.
Interactive Swagger docs are at `http://localhost:3000/api`.

---

## API Reference

All protected endpoints require an `Authorization: Bearer <token>` header.

### Authentication

| Method | Endpoint           | Auth | Description                                |
| ------ | ------------------ | ---- | ------------------------------------------ |
| `POST` | `/auth/otp/send`   | —    | Send a 6-digit OTP to an email address     |
| `POST` | `/auth/otp/verify` | —    | Verify OTP and receive a JWT + user object |

**Auth flow:** Call `/auth/otp/send` with `{ "email": "..." }`, then `/auth/otp/verify` with `{ "email": "...", "code": "..." }`. A user account is created automatically on first login. OTPs expire after 10 minutes.

### Matches

All match endpoints are public.

| Method | Endpoint                    | Description                          |
| ------ | --------------------------- | ------------------------------------ |
| `GET`  | `/matches/videogames`       | List all 10 supported game slugs     |
| `GET`  | `/matches?videogame=<slug>` | Upcoming and live matches for a game |
| `GET`  | `/matches/:pandaMatchId`    | Single match by PandaScore ID        |

Add `?includeNonBettable=true` to include matches that can't be bet on.

### Bets

| Method | Endpoint        | Auth        | Description                |
| ------ | --------------- | ----------- | -------------------------- |
| `GET`  | `/bets/history` | JWT         | Current user's bet history |
| `POST` | `/bets/book`    | JWT         | Place a bet on a match     |
| `GET`  | `/bets`         | JWT + Admin | All bets across all users  |

### Users

| Method  | Endpoint               | Auth        | Description                                                   |
| ------- | ---------------------- | ----------- | ------------------------------------------------------------- |
| `GET`   | `/users/me`            | JWT         | Current user profile                                          |
| `PATCH` | `/users/me/onboarding` | JWT         | Set display name, complete onboarding                         |
| `POST`  | `/users/me/avatar`     | JWT         | Upload profile picture (`multipart/form-data`, field: `file`) |
| `GET`   | `/users/leaderboard`   | JWT         | Top users by balance (default 50, max 100)                    |
| `POST`  | `/users/replenish`     | JWT         | Add virtual funds to balance                                  |
| `GET`   | `/users`               | JWT + Admin | List all users                                                |
| `POST`  | `/users`               | JWT + Admin | Create a user                                                 |
| `PATCH` | `/users/:id/ban`       | JWT + Admin | Ban a user                                                    |
| `PATCH` | `/users/:id/unban`     | JWT + Admin | Unban a user                                                  |

New users start with a balance of **1000**.

---

## Settlement System

The settlement system runs as a background interval (not a cron schedule) and resolves bets automatically.

**To enable it**, set `SETTLEMENT_ENABLED=true` in your environment. It is disabled by default.

**How it works:**

1. Queries all bets with `result = ACTIVE` grouped by `pandaMatchId`
2. For each unique match, fetches the current status from PandaScore
3. If the match is **finished** → determines the winner and marks bets as `WIN` or `LOSE`, paying out 1.9× the stake to winners
4. If the match is **canceled or postponed** → marks bets as `CANCELLED` and refunds the full stake to each user

All balance updates and bet result writes are wrapped in `prisma.$transaction()` to prevent partial updates.
