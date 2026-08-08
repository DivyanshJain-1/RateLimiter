# LinkSnap

A URL shortener with a hand-built rate limiter and a live analytics dashboard.

**Live pitch (for your resume/interview):** "A bit.ly clone that implements
its own token-bucket rate limiter and base62 ID encoding from scratch,
with click analytics (referrers, browsers, time-series) visualized in a
React dashboard."

## Why this project, not just another CRUD app

Two pieces of this are genuine system-design topics, not boilerplate:

1. **Rate limiting** (`backend/src/rateLimiter.js`) — implements the
   token-bucket algorithm by hand instead of `npm install express-rate-limit`.
   This is a real interview question ("design a rate limiter") turned into
   working, tested code.
2. **Short code generation** (`backend/src/shortCode.js`) — base62-encodes
   the database auto-increment ID instead of generating random strings, so
   codes are as short as possible with zero collision risk and zero
   collision-checking overhead.

Everything else (Express routes, SQLite, a React dashboard) is standard
full-stack plumbing — necessary, but not what makes this project stand out.
Lead with the two things above when you talk about it.

## Stack

- **Backend:** Node.js, Express, SQLite (via `better-sqlite3`)
- **Frontend:** React (Vite), Recharts for charts
- **No external services required** — SQLite is a file, not a server, so
  this runs with zero setup. (See "Scaling this up" below for what you'd
  swap in for production.)

## Project structure

```
linksnap/
├── backend/
│   ├── src/
│   │   ├── server.js       # Express app + all routes
│   │   ├── rateLimiter.js  # Token bucket algorithm (the centerpiece)
│   │   ├── shortCode.js    # Base62 encoding
│   │   └── db.js           # SQLite schema + connection
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx            # Main page: create form + link list
    │   ├── BucketGauge.jsx    # Live visualization of your rate-limit bucket
    │   ├── AnalyticsPanel.jsx # Charts for a selected link
    │   └── main.jsx
    └── package.json
```

## Running it locally

```bash
# Terminal 1 — backend (port 4000)
cd backend
npm install
node src/server.js

# Terminal 2 — frontend (port 5173)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Try creating 11+ links quickly — the bucket
gauge in the top-right will drain and the 11th request will get a 429.

## How the rate limiter actually works

Full comments are in `backend/src/rateLimiter.js`, but the short version:

- Each client (by IP) gets a bucket holding up to `capacity` tokens.
- Tokens refill continuously at `refillRatePerSec`.
- Every request costs 1 token; if the bucket's empty, the request is
  rejected with `429` and a `Retry-After` header.
- State is `{ tokens, lastRefillTimestamp }` per client — O(1) memory,
  O(1) time per request. No per-request timestamp log needed.

This beats a naive "count requests in the last 60 seconds" fixed-window
counter because fixed windows have a **boundary burst problem**: a client
can send 2x the intended rate by timing requests around the window edge
(e.g. 100 requests at 0:59, then 100 more at 1:01 — 200 requests in 2
seconds, still "within limit" by the counter's logic). Token bucket has no
such edge because refill is continuous, not reset-on-a-clock.

## Scaling this up (great interview talking points)

- **Multi-instance rate limiting:** the bucket state currently lives in an
  in-process `Map`, which only works if all traffic hits one server
  instance. To rate-limit correctly across multiple instances, move the
  bucket state to Redis and do the refill/consume math atomically (Lua
  script or `INCR`+`EXPIRE`) — same algorithm, shared storage.
- **Database:** SQLite is perfect for a single-instance demo. At real
  scale you'd move to Postgres, and if link volume got very high, shard
  the `clicks` table by time (it's the fast-growing one) while keeping
  `links` on a single table.
- **Caching redirects:** the redirect lookup (`GET /:code`) is the hottest
  path in the whole system. Put a Redis cache in front of it (code → long
  URL) so most redirects never touch the database at all.

## What to say in an interview

- "I designed a token bucket over a fixed window specifically to avoid the
  boundary-burst problem — here's how..." (walk through the example above)
- "Short codes are base62-encoded row IDs, not random strings, so there's
  no collision checking and codes stay minimal in length as the table grows."
- "The redirect path and the analytics-write path are decoupled — logging
  a click never blocks or slows down the actual redirect."
