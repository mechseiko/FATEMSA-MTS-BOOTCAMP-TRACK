# Deploying the MTS Bootcamp site — end to end

This is the full runbook: Firebase for the database, Vercel for the site and
API, Render as an optional API host, and finally importing the roster so the
site actually works.

**Current deployment**

| Thing | Value |
| --- | --- |
| Site | https://mts-bootcamp.vercel.app |
| Leaderboard | https://mts-bootcamp.vercel.app/leaderboard |
| Tutor console | https://mts-bootcamp.vercel.app/tutor |
| Vercel project | `mts-bootcamp` (team `amuda-abdulqoyum-s-projects`) |
| API | same project, under `/api` |
| Database | Firebase Firestore (needs the env var below) |

---

## Fast path — Firebase and Vercel already exist

If the Firebase project and Firestore database are already created and Vercel is
already deployed (the situation today), you only need these five steps. Render
is **not** used.

1. **Firebase** → gear → **Project settings** → **Service accounts** →
   **Generate new private key**. A `.json` file downloads to your computer.
   Keep it there; it does **not** go into the repository.
2. Turn that file into one line of base64 (commands in 1.5 below).
3. **Vercel** → `mts-bootcamp` → **Settings → Environment Variables** → add
   `FIREBASE_SERVICE_ACCOUNT_BASE64` with that string (Production) → Save.
4. **Deployments** → latest → **⋯ → Redeploy** (or push any commit).
5. **Roster** → `/tutor` → tutor password → Roster tab → paste or upload the
   list → **Import roster**.

Then set a code per track and the site is live. Sections 1 and 2 below are the
full version of these steps with screenshots-in-words; section 4 (Render) can
be skipped entirely.

---

## 0. What runs where

```
Browser ──► Vercel (index.html, leaderboard.html)
                │  /api/*  Vercel functions  ──► Firestore (Firebase)
                │
                └─ optional: /api/* proxied to Render instead
```

| Service | Job | Required? |
| --- | --- | --- |
| **Firebase** | Stores students, codes, attendance, marks | Yes |
| **Vercel** | Hosts the pages and the API functions | Yes |
| **Render** | Hosts the same API as a separate always-on service | Optional |

You only need Render if you want the API outside Vercel. For this bootcamp the
Vercel setup is enough; part 4 explains Render anyway.

---

## 1. Firebase — the database (about 10 minutes)

### 1.1 Create the project

1. Open https://console.firebase.google.com
2. **Add project** → name it `fatemsa-mts` (anything works) → continue.
3. Google Analytics is not needed; turn it off.

### 1.2 Create Firestore

1. In the left menu: **Build → Firestore Database**.
2. **Create database**.
3. Choose **Production mode** (rules are added in the next step).
4. Pick a region close to Nigeria (`eur3` or `nam5` are fine) → **Enable**.

### 1.3 Lock down the rules

The browser never talks to Firestore; only the API does, using the Admin SDK.
So clients can be denied everything.

1. Firestore → **Rules** tab.
2. Replace the contents with `firestore.rules` from this repo:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

3. **Publish**.

### 1.4 Create the service account key

1. Click the gear → **Project settings** → **Service accounts**.
2. **Generate new private key** → **Generate key**.
3. A `.json` file downloads. **Never commit this file** (`*.json` keys are
   already ignored by name if you rename it `service-account.json`).

### 1.5 Base64 the key

The Vercel env var holds the JSON as one base64 string.

**Windows PowerShell** (adjust the path):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\fatemsa-mts-firebase-adminsdk-xxxxx.json"))
```

Copy the entire output — one long line, no spaces or line breaks.

**macOS:**

```bash
base64 -i ~/Downloads/service-account.json | tr -d '\n'
```

**Linux:**

```bash
base64 -w0 ~/Downloads/service-account.json
```

Keep this string somewhere safe; it is the database password.

---

## 2. Vercel — the site and the API (about 5 minutes)

### 2.1 Import the repository

1. Open https://vercel.com/new
2. Import `mechseiko/FATEMSA-MTS-BOOTCAMP-TRACK` (the fork).
3. Framework preset: **Other**. Leave build command, output directory and
   install command empty. Root directory: `./`.

### 2.2 Environment variables

Before pressing Deploy, add these under **Environment Variables**:

| Name | Value | Environments |
| --- | --- | --- |
| `TUTOR_KEY` | a long random string, e.g. `mts-` + 18 random characters | Production, Preview |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | the long base64 string from 1.5 | Production, Preview |

`TUTOR_KEY` is what the tutor types into the console. It is never stored in
the repository and never written to Firestore.

### 2.3 Deploy

Press **Deploy**. The first build takes about a minute.

### 2.4 Verify the API

Open these two URLs (replace with your project URL):

- `https://<project>.vercel.app/api/leaderboard` → JSON with
  `"builders": 0` and an empty `students` array.
- `https://<project>.vercel.app/api/status` → `{"cohort":"MTS Bootcamp '26","open":[]}`.

If either returns an error, check **Deployments → Functions → Logs**. The usual
cause is a missing or malformed `FIREBASE_SERVICE_ACCOUNT_BASE64`.

### 2.5 If you use the CLI instead

```bash
npm i -g vercel
vercel login
cd path/to/repo
vercel link            # creates/links the project
vercel env add TUTOR_KEY production
vercel env add FIREBASE_SERVICE_ACCOUNT_BASE64 production
vercel --prod
```

The repository is already connected to the `mts-bootcamp` project, so a push to
`main` redeploys automatically.

### 2.6 Optional: custom domain

Vercel → project → **Settings → Domains** → add the domain and follow the DNS
instructions from your registrar.

---

## 3. First run — from empty database to a working site (5 minutes)

Everything below happens on the live site; no code changes.

### 3.1 Open the tutor console

1. Go to `https://<project>.vercel.app/tutor`.
2. Enter the tutor password (`TUTOR_KEY`) and press **Unlock**.

You should see the session picker and "0 builders on the roster".

### 3.2 Import the roster

1. Switch to the **Roster** tab.
2. Paste or upload the list. CSV columns are `email,name,track`; JSON can be a
   list of `{ "email", "name", "track" }` objects. Name is optional.

```
email,name,track
aisha@example.com,Aisha Ibrahim,AI/ML
musa@example.com,Musa Bello,Hardware
tunde@example.com,Tunde Ojo,Web
ifeoma@example.com,Ifeoma Obi,Product Design
```

3. Press **Import roster**.
4. Expected: **"N builders imported. X AI/ML · Y Hardware · …"** and the status
   pill shows the new roster size.

Track names can be `Hardware`, `AI/ML`, `Product Design`, `Web`; common
variants (`AI`, `ML`, `CAD`, `IoT`, `Software`) are normalised.

To remove someone, press **Remove** next to their name under **Current roster**.
Their attendance records and marks are deleted with them; the action cannot be
undone.

To wipe the whole cohort, use **Delete all students** in the red danger zone and
type `DELETE` when prompted. That removes every student, all attendance and all
marks — use it only when starting a new cohort.

If the import fails, see Troubleshooting.

### 3.3 Set the code for each track

1. **Check-in codes** tab.
2. Pick the session (the next one is preselected).
3. Pick the track and press **Generate 6-digit code**.
4. Repeat for the other tracks that meet today. Four codes can be open at once.
5. Press **Copy message** and paste it in the Meet chat, or use **Copy link**.

Each new code replaces the previous code for that session + track. Codes
expire after 3 hours or when you press **Close**.

### 3.4 Test as a student

1. Open `https://<project>.vercel.app/leaderboard` in a private window.
2. Enter a roster email and one of the codes, press **Check in**.
3. Expected: **"Checked in for Week X - Saturday. +3 points. You now have 3
   points."** and the table refreshes to show the new total.

The same email + code again returns "already checked in". A code from another
track returns "That code is for the X track". A wrong or closed code returns
"not active" or "expired".

### 3.5 Marks

**Projects & activeness** → type points → **Save marks**. Totals and ranks
update immediately.

### 3.6 What students see

- One link: `https://<project>.vercel.app/leaderboard`
- The check-in card at the top (green when a session is open).
- The table, track filters, search, and **Find my standing** by email.
- `?code=XXXXXXXX` pre-fills the code if you share the **Copy link** URL.

---

## 4. Render — optional separate API (about 10 minutes)

Use this only if you want the API as its own service, for example to keep it
independent of Vercel or to run the same code locally in production mode.

The repository already contains `server.mjs` (the same handlers as the Vercel
functions) and a Render blueprint.

### 4.1 Create the service

1. https://dashboard.render.com → **New → Blueprint**.
2. Connect the same GitHub repository.
3. Render reads `render.yaml` and proposes `mts-checkin-api` (free plan).
4. Set the environment variables:
   - `TUTOR_KEY` — use the same value as Vercel (or a new one; the tutor must
     type whichever key this service uses).
   - `FIREBASE_SERVICE_ACCOUNT_BASE64` — the same base64 string.
5. **Apply**. The first build installs `firebase-admin` and starts
   `node server.mjs`.
6. Health check: `https://<service>.onrender.com/api/health` →
   `{"ok":true,"store":"firestore"}`.

### 4.2 Point the site at Render

The page uses `data/config.json` to find the API:

```json
{
  "apiBase": "https://<service>.onrender.com"
}
```

1. Edit `data/config.json` in the repository.
2. Commit and push to `main`.
3. Vercel redeploys; the page now sends check-ins and reads the leaderboard
   from Render.

To go back to the Vercel API, set `apiBase` to `""` and push.

### 4.3 Things to know about Render's free plan

- The service sleeps after 15 minutes without traffic. The first request after
  that takes roughly 30–60 seconds. Open the tutor console a few minutes before
  class to wake it.
- Disk is ephemeral, which is fine: all data is in Firestore.
- CORS is open (`*`) so the Vercel page can call it. The tutor key still
  protects every write.

---

## 5. Ongoing use

**Every class**

1. Wake the service (Vercel or Render) and open the tutor console.
2. Set a code for each track meeting that day.
3. Share the codes; students check in.
4. Press **Close** when class ends (optional; codes expire anyway).

**New cohort or corrected list**

Re-import the full roster from the Roster tab. Imports merge by email hash;
new rows are added, existing ones keep their points.

**New session dates**

The 12 dates live in `lib/sessions.js` (API) and `data/sessions.json` (fallback
build). Change both if the calendar moves.

---

## 6. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `Wrong tutor key` | The console key and `TUTOR_KEY` differ. Update the env var and redeploy, or retype the key. |
| `Server error` / 500 on import | Usually Firebase is not configured: check `FIREBASE_SERVICE_ACCOUNT_BASE64` in Vercel → Settings → Environment Variables, then redeploy. Check Functions logs. |
| `/api/leaderboard` returns 500 | Same as above, or the service account belongs to another project. Regenerate the key from the correct Firebase project. |
| `5 NOT_FOUND` or `permission denied` in logs | Firestore database was not created, or the service account is from a different project. Open the service-account JSON, read `project_id`, and make sure **that** project has a Firestore **Native mode** database named `(default)`. |
| "Firestore database not found" on the page | Same cause: a Realtime Database is not a Firestore database. Create Firestore, not Realtime Database. |
| `That email is not on the admitted list` | Re-import the roster with the exact address; emails are lowercased and trimmed. |
| `That code is for the X track` | Student is using another track's code. Use the code for their roster track. |
| `That code is not active` / `expired` | The code was closed, replaced, or is older than 3 hours. Set a new code. |
| Table empty after import | Open `/api/leaderboard` directly. If it shows builders but the page does not, hard-refresh; if it shows none, the import wrote to another project. |
| Import says 0 imported | CSV has no usable rows; check the header/columns and the error list under the result. |
| Render 502 / slow first request | Free instance asleep. Wait up to a minute, then retry. |
| Vercel build fails on `firebase-admin` | Node version: keep `"engines": { "node": "22.x" }`; redeploy without cache. |
| Page still uses the old API after editing config | `data/config.json` is cached by the browser; hard-refresh, and make sure the commit deployed. |

---

## 7. Security checklist

- [ ] The tutor password is only shared with tutors; change it if it leaks.
- [ ] `service-account.json` is not in the repository or in chat.
- [ ] Firestore rules deny all client reads and writes.
- [ ] Codes are closed or expire after class.
- [ ] Emails are hashed before storage; the public API never returns them.

---

## Appendix — local development

```bash
npm install
TUTOR_KEY=dev npm run dev:api     # http://localhost:3000, file store
python -m http.server 8123          # static pages

# http://localhost:8123/leaderboard.html?api=http://localhost:3000
```

Without Firebase credentials the API writes to `.data/db.json`, so the whole
flow works offline. `?api=` overrides `data/config.json`, which overrides the
same-origin default.

To preview the design with fake builders: `leaderboard.html?demo=1`.
