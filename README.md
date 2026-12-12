# MTS Bootcamp '26 — site, check-in API and live standings

Static pages on Vercel, data in Firebase Firestore. In class the tutor sets a
code per track, students enter their email and that code, and the leaderboard
updates immediately. No ticking names off a list, no student accounts.

- **Live:** https://mts-bootcamp.vercel.app
- **Landing page:** `index.html` (registration closed)
- **Leaderboard + check-in:** `leaderboard.html` → https://mts-bootcamp.vercel.app/leaderboard
- **Tutor console:** `tutor.html` → https://mts-bootcamp.vercel.app/tutor
- **API:** `api/` (Vercel functions)
- **Preview with sample builders:** `leaderboard.html?demo=1`

The Vercel project is `mts-bootcamp` (team `amuda-abdulqoyum-s-projects`) and is
connected to this repository, so pushing to `main` redeploys it.

## How it works

```
Tutor picks session + track, types a code
        │  POST /api/teacher/code   (tutor key)
        ▼
Firestore /codes/{CODE}  →  session, track, expiry
        │
Tutor reads the code in the Meet chat
        │
Student enters email + code
        │  POST /api/checkin
        ▼
API checks the code, the roster and for duplicates
        │
Firestore /attendance/{session}__{track}__{student}
        │
GET /api/leaderboard  →  the table on the page
```

Four tracks can have a code open at the same time. A student can only use the
code for their own track, can only check in once per session, and only while
the code is open.

## Setup

The complete, click-by-click runbook is **[DEPLOY.md](DEPLOY.md)** — Firebase,
Vercel, the optional Render API, and the first roster import.

Short version:

1. **Firebase** — create a project, Firestore in production mode, publish
   `firestore.rules`, generate a service account key and base64 it.
2. **Vercel** — import this repository, set `TUTOR_KEY` and
   `FIREBASE_SERVICE_ACCOUNT_BASE64`, deploy.
3. **First run** — `/tutor` → tutor password → Roster → paste or upload the
   list → Import. Then press Generate code per track and share it.

## Scoring

| Source | Points |
| --- | --- |
| Live session check-in | +3 per session, 12 sessions (36 available) |
| Projects/Assignments | Set by the tutor |
| Activeness | Set by the tutor |

`total = attendance + projects/assignments + activeness`. Ties break on attendance,
then projects/assignments, then name.

## Data model

```
students/{emailHash}                 name, track
codes/{CODE}                         sessionId, track, label, date, expiresAt
attendance/{session}__{track}__{id}  studentId, sessionId, track, at
marks/{emailHash}                    projects, activeness
```

The attendance document id is deterministic, so a second check-in fails at the
database level instead of relying on a read-then-write race.

## Privacy and cheating

- Emails are hashed to a 16-character id before storage; the public API only
  ever returns names, tracks and points.
- Codes are six digits, generated in the console, and expire (3 hours by default). They are meant to
  be read aloud in a live class.
- A code is bound to one track and one session, and the API rejects a student
  whose roster track does not match.
- The tutor key is the only secret in the UI. It is kept in `sessionStorage`
  and never written to Firestore.

## Working locally

```bash
npm install
TUTOR_KEY=dev npm run dev:api        # http://localhost:3000, file store
python -m http.server 8123             # static pages

# open http://localhost:8123/leaderboard.html?api=http://localhost:3000
```

Without `FIREBASE_SERVICE_ACCOUNT_BASE64` the API writes to `.data/db.json`,
so the whole flow can be tested offline. `?api=` overrides the API origin; on
Vercel it is same-origin and needs nothing.

## Files

```
index.html                 bootcamp page
leaderboard.html           standings and student check-in
tutor.html                 tutor console (codes, roster, marks)
DEPLOY.md                  the full Firebase + Vercel + Render runbook
server.mjs                 standalone API server (Render / local)
render.yaml                Render blueprint
vercel.json                Vercel routing and function limits
api/checkin.js             POST check-in
api/status.js              open sessions (no codes)
api/leaderboard.js         standings payload
api/teacher/code.js        set a code for session + track
api/teacher/close.js       close a code
api/teacher/state.js       open codes and counts
api/teacher/roster.js      import admissions CSV
api/teacher/marks.js       save projects/assignments + activeness
lib/store.js               Firestore, or a JSON file for local runs
lib/score.js               points, ranks, track summaries
lib/sessions.js            the 12 sessions and the four tracks
firestore.rules            deny all client access
data/config.json           optional external API URL (Render)
```

## Troubleshooting

- **"Wrong tutor key"** — the key in the console must match `TUTOR_KEY` on
  Vercel exactly.
- **"That code is not active"** — it was closed, replaced by a newer code for
  the same track, or it expired.
- **"That code is for the X track"** — the student's roster track does not
  match; use that track's code or fix the roster.
- **"Email is not on the admitted list"** — re-import the roster with the
  address the student actually registered with.
- **Import succeeds but the table is empty** — check that the deploy has the
  Firebase env var; `/api/leaderboard` returns the same data the page shows.
