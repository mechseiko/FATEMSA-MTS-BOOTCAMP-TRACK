# MTS Bootcamp '26 — site and live standings

The bootcamp landing page and a live attendance/leaderboard portal that runs
entirely from this repository. No Google Sheet, no Apps Script, no separate
dashboard to keep in sync.

| Page | What it is |
| --- | --- |
| `index.html` | Public bootcamp page. Registration is closed. |
| `leaderboard.html` | Live standings for builders, plus the TA console used to publish data. |
| `data/` | The source of truth: roster, session calendar, attendance and marks. |
| `scripts/build-leaderboard.mjs` | Rebuilds `data/leaderboard.json` from the CSV files. |
| `.github/workflows/leaderboard.yml` | Runs that build on every commit to `main`. |

## How it works

Data lives in plain CSV files. A GitHub Action turns them into
`data/leaderboard.json` after every commit, and `leaderboard.html` renders it.
The whole loop takes about a minute.

```
data/roster.csv ─┐
data/attendance/*.csv ─┼─> Action: node scripts/build-leaderboard.mjs ─> data/leaderboard.json ─> leaderboard.html
data/marks.csv ──┘
data/sessions.json ┘
```

## One-time setup

1. **Turn on GitHub Pages.** Repository → Settings → Pages → Source:
   *Deploy from a branch* → branch `main`, folder `/ (root)` → Save.
   The site appears at `https://<your-username>.github.io/FATEMSA-MTS-BOOTCAMP-TRACK/`.
2. **Preview the design** with fictional builders:
   `…/leaderboard.html?demo=1` (nothing in preview mode is published).
3. **Import the roster.** Open `leaderboard.html` → **TA console** → Roster,
   paste the admissions CSV (`email,name,track`), press **Preview roster**,
   then **Open commit page** and commit. Builders appear in the table after the
   Action finishes.

Only a person with write access to the repository can publish, which is what
you want: TAs sign in to GitHub and commit. Students only read.

**Who can publish.** Invite each TA under Settings → Collaborators, or let one
TA publish for all four tracks. Publishing only needs a browser and a GitHub
login; the console works on a phone. Attendance is taken from the Meet
participant list rather than a student-facing code, so there is no backend to
deploy, no code to leak, and no way for a builder to check in from home.

## Every session

1. Open **TA console → Attendance**.
2. Pick the session. Anyone already logged is pre-ticked.
3. Tick the builders who were in the Meet. Use the search box to find names.
4. Press **Generate attendance file**.
5. First time for a session: **Open commit page**, then commit on GitHub.
   Correcting a session that already exists: the CSV is copied to your
   clipboard — open the file on GitHub, select all, paste, commit.

Each tick is 3 points. A builder cannot score twice for the same session.

## Marks

**TA console → Projects & activeness**, type each builder's points, generate,
paste over `data/marks.csv` on GitHub, commit. You can also edit
`data/marks.csv` directly if you prefer CSV:

```
id,projects,activeness
9f2a...c1,17,15
```

- `projects` — points for weekly milestones and the capstone.
- `activeness` — weekly participation, typically +5 per active week.

Attendance points are separate and come from the attendance files, so there is
nothing to keep in sync by hand.

## Scoring

| Source | Points |
| --- | --- |
| Live session attendance | +3 per session, 12 sessions (36 available) |
| Projects | Set by the track lead |
| Activeness | Set by the track lead |

`total = attendance + projects + activeness`. Ties are broken by attendance,
then projects, then name. Ranks are recalculated on every build.

## Privacy

The repository is public, so it never contains student email addresses:

- Roster emails are hashed to a 16-character id **in the browser** before the
  file is generated. `data/roster.csv` only holds `id,name,track`.
- A student's lookup on the page hashes the typed address locally and compares
  ids; the address is never sent anywhere.
- Names and tracks are public — that is the point of a leaderboard.

## Files

```
index.html                     bootcamp page
leaderboard.html               standings + TA console
data/sessions.json             the 12 session dates and points rules
data/roster.csv                id,name,track (created by the first import)
data/attendance/<SESSION>.csv  one builder id per line, file name = session id
data/marks.csv                 id,projects,activeness
data/leaderboard.json          generated, do not edit by hand
data/demo/…                    generated sample data for ?demo=1
```

## Troubleshooting

- **"The standings file could not be loaded"** — Pages is off, or the first
  build has not run yet. Check Settings → Pages, then the Actions tab.
- **A commit did not change the table** — the Action only runs on pushes to
  `main` that touch `data/` or `scripts/`. Check the Actions tab for the run.
- **A student cannot find their standing** — the email they typed does not match
  the roster. Re-import the full roster with the corrected address.
- **Attendance for the wrong session** — edit that session's file in
  `data/attendance/` and remove the line, then commit.
- **Working locally** — serve the folder (`python -m http.server`) rather than
  opening the HTML from disk, otherwise the browser blocks the JSON fetch.
  Run `node scripts/build-leaderboard.mjs` to refresh the data after editing CSVs.
