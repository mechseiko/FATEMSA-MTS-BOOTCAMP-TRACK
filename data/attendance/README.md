# Attendance files

One file per session, named after the session id in `data/sessions.json`
(`W1_SAT.csv`, `W1_SUN.csv`, ... `W6_SUN.csv`). Each line is one builder id.

```
# Week 1 - Saturday, 21 Nov 2026
3f9a1c07b2d84e15
8c2b5d91a0f34e77
```

Builder ids are the hashes in `data/roster.csv`. Do not type them by hand -
the TA console on `leaderboard.html` generates these files for you from a
checklist of names.

Each id in a session file is worth **3 points**. The same id twice in one file
still counts once, and a builder cannot earn more than 3 points for a session.

Delete a line to undo a check-in; add one to correct a missing check-in.
Commit, and the GitHub Action rebuilds the table in about a minute.
