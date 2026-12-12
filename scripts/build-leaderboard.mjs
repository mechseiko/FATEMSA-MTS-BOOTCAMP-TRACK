#!/usr/bin/env node
/**
 * MTS Bootcamp '26 - leaderboard builder
 *
 * Reads the plain CSV files in data/ and writes the single JSON file that
 * leaderboard.html renders:
 *
 *   data/roster.csv          id,name,track
 *   data/attendance/*.csv    one builder id per line, file name = session id
 *   data/marks.csv           id,projects,activeness
 *   data/sessions.json       session calendar + points rules
 *
 * Run with:  node scripts/build-leaderboard.mjs
 * Add --strict to exit with code 1 when validation warnings are found.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const TRACK_ORDER = ['Hardware', 'AI/ML', 'Product Design', 'Web'];
const TRACK_ALIASES = new Map([
  ['hardware', 'Hardware'],
  ['hardware & iot', 'Hardware'],
  ['hardware and iot', 'Hardware'],
  ['iot', 'Hardware'],
  ['ai/ml', 'AI/ML'],
  ['ai', 'AI/ML'],
  ['aiml', 'AI/ML'],
  ['ml', 'AI/ML'],
  ['ai & machine learning', 'AI/ML'],
  ['machine learning', 'AI/ML'],
  ['product design', 'Product Design'],
  ['product design (cad)', 'Product Design'],
  ['product', 'Product Design'],
  ['cad', 'Product Design'],
  ['web', 'Web'],
  ['web & software', 'Web'],
  ['software', 'Web'],
]);

const warnings = [];

/* ------------------------------------------------------------------ */
/* CSV helpers                                                         */
/* ------------------------------------------------------------------ */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else { quoted = false; }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** CSV rows minus blank lines and # comment lines. */
function readRows(text) {
  return parseCsv(text.replace(/^\uFEFF/, ''))
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.length && cells.some((cell) => cell !== ''))
    .filter((cells) => !cells[0].startsWith('#'));
}

function readTable(file, requiredHeaders) {
  if (!existsSync(file)) return { rows: [], missing: true };
  const rows = readRows(readFileSync(file, 'utf8'));
  if (!rows.length) return { rows: [], empty: true };

  const header = rows[0].map((cell) => cell.toLowerCase());
  const indexes = {};
  for (const name of requiredHeaders) {
    const at = header.indexOf(name);
    if (at === -1) {
      warnings.push(`${basename(file)}: missing the "${name}" column in its header row.`);
      return { rows: [], badHeader: true };
    }
    indexes[name] = at;
  }

  return {
    rows: rows.slice(1).map((cells) => {
      const record = {};
      for (const [name, at] of Object.entries(indexes)) record[name] = cells[at] ?? '';
      return record;
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

function normalizeTrack(raw, where) {
  const value = String(raw ?? '').trim();
  const key = value.toLowerCase().replace(/\s+/g, ' ');
  if (!key) {
    warnings.push(`${where}: no track set, listed as "Unassigned".`);
    return 'Unassigned';
  }
  const match = TRACK_ALIASES.get(key);
  if (!match) {
    warnings.push(`${where}: track "${value}" is not one of ${TRACK_ORDER.join(', ')}. Kept as typed.`);
    return value;
  }
  return match;
}

function toPoints(raw, where, field) {
  if (raw === '' || raw === undefined) return 0;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    warnings.push(`${where}: ${field} "${raw}" is not a number, counted as 0.`);
    return 0;
  }
  if (value < 0) {
    warnings.push(`${where}: ${field} is negative, counted as 0.`);
    return 0;
  }
  return Math.round(value * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

function loadConfig() {
  const file = join(DATA, 'sessions.json');
  if (!existsSync(file)) {
    console.error('FATAL: data/sessions.json is missing.');
    process.exit(1);
  }
  const config = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(config.sessions) || !config.sessions.length) {
    console.error('FATAL: data/sessions.json has no sessions.');
    process.exit(1);
  }
  return {
    cohort: config.cohort || "MTS Bootcamp '26",
    attendancePoints: Number(config.attendancePoints) || 3,
    sessions: config.sessions,
  };
}

function loadRoster() {
  const { rows, missing, badHeader } = readTable(join(DATA, 'roster.csv'), ['id', 'name', 'track']);
  if (missing) {
    warnings.push('data/roster.csv does not exist yet. Import the roster from the tutor console.');
    return [];
  }
  if (badHeader) return [];

  const seen = new Set();
  const roster = [];

  for (const [i, row] of rows.entries()) {
    const id = row.id.toLowerCase();
    const name = row.name.trim();
    if (!id) { warnings.push(`data/roster.csv line ${i + 2}: empty id, row skipped.`); continue; }
    if (!/^[a-f0-9]{8,64}$/.test(id)) {
      warnings.push(`data/roster.csv line ${i + 2}: id "${row.id}" is not a hash. Use the tutor console to add builders.`);
      continue;
    }
    if (seen.has(id)) { warnings.push(`data/roster.csv: duplicate id ${id}, row skipped.`); continue; }
    if (!name) warnings.push(`data/roster.csv line ${i + 2}: builder has no name.`);

    seen.add(id);
    roster.push({
      id,
      name: name || 'Unnamed builder',
      track: normalizeTrack(row.track, `data/roster.csv line ${i + 2}`),
    });
  }

  if (!roster.length) warnings.push('The roster is empty. Add builders from the tutor console.');
  return roster;
}

function loadAttendance(sessionIds) {
  const dir = join(DATA, 'attendance');
  const attendance = new Map();
  if (!existsSync(dir)) return attendance;

  for (const file of readdirSync(dir)) {
    if (!file.toLowerCase().endsWith('.csv')) continue;
    const sessionId = basename(file, '.csv');
    if (!sessionIds.has(sessionId)) {
      warnings.push(`data/attendance/${file}: "${sessionId}" is not a session in sessions.json, file ignored.`);
      continue;
    }
    const ids = readRows(readFileSync(join(dir, file), 'utf8'))
      .map((cells) => (cells[0] || '').toLowerCase())
      .filter(Boolean);
    attendance.set(sessionId, new Set(ids));
  }
  return attendance;
}

function loadMarks() {
  const { rows, missing } = readTable(join(DATA, 'marks.csv'), ['id', 'projects', 'activeness']);
  if (missing) warnings.push('data/marks.csv does not exist yet; projects/assignments and activeness are 0.');

  const marks = new Map();
  for (const [i, row] of rows.entries()) {
    const id = row.id.toLowerCase();
    if (!id) continue;
    if (marks.has(id)) warnings.push(`data/marks.csv line ${i + 2}: duplicate row for ${id}, last one wins.`);
    marks.set(id, {
      projects: toPoints(row.projects, `data/marks.csv line ${i + 2}`, 'projects'),
      activeness: toPoints(row.activeness, `data/marks.csv line ${i + 2}`, 'activeness'),
    });
  }
  return marks;
}

/* ------------------------------------------------------------------ */
/* Payload                                                             */
/* ------------------------------------------------------------------ */

function computePayload(config, roster, attendance, marks, { demo = false } = {}) {
  const sessionIds = new Set(config.sessions.map((session) => session.id));
  const byId = new Map();

  const students = roster.map((builder) => {
    const student = {
      id: builder.id,
      name: builder.name,
      track: builder.track,
      sessions: [],
      attendanceCount: 0,
      attendancePts: 0,
      projectPts: 0,
      activenessPts: 0,
      total: 0,
      rank: 0,
    };
    byId.set(builder.id, student);
    return student;
  });

  for (const [sessionId, ids] of attendance) {
    if (!sessionIds.has(sessionId)) continue;
    for (const id of ids) {
      const student = byId.get(id);
      if (!student) {
        warnings.push(`data/attendance/${sessionId}.csv: id ${id} is not in the roster, ignored.`);
        continue;
      }
      if (student.sessions.includes(sessionId)) continue;
      student.sessions.push(sessionId);
    }
  }

  for (const [id, mark] of marks) {
    const student = byId.get(id);
    if (!student) {
      warnings.push(`data/marks.csv: id ${id} is not in the roster, ignored.`);
      continue;
    }
    student.projectPts = mark.projects;
    student.activenessPts = mark.activeness;
  }

  for (const student of students) {
    student.sessions.sort(
      (a, b) => config.sessions.findIndex((s) => s.id === a) - config.sessions.findIndex((s) => s.id === b),
    );
    student.attendanceCount = student.sessions.length;
    student.attendancePts = student.attendanceCount * config.attendancePoints;
    student.total = Math.round(
      (student.attendancePts + student.projectPts + student.activenessPts) * 10,
    ) / 10;
  }

  students.sort(
    (a, b) =>
      b.total - a.total ||
      b.attendancePts - a.attendancePts ||
      b.projectPts - a.projectPts ||
      a.name.localeCompare(b.name),
  );
  students.forEach((student, index) => { student.rank = index + 1; });

  const sessionCounts = new Map();
  for (const student of students) {
    for (const sessionId of student.sessions) {
      sessionCounts.set(sessionId, (sessionCounts.get(sessionId) || 0) + 1);
    }
  }

  const sessions = config.sessions.map((session) => {
    const ids = attendance.get(session.id);
    return {
      id: session.id,
      label: session.label,
      short: session.short,
      date: session.date,
      week: session.week,
      recorded: Boolean(ids),
      checkins: sessionCounts.get(session.id) || 0,
    };
  });

  const builders = students.length;
  const totalPoints = students.reduce((sum, student) => sum + student.total, 0);
  const checkins = sessions.reduce((sum, session) => sum + session.checkins, 0);

  const tracks = TRACK_ORDER.concat(
    [...new Set(students.map((student) => student.track))].filter((track) => !TRACK_ORDER.includes(track)),
  ).map((name) => {
    const members = students.filter((student) => student.track === name);
    const points = members.reduce((sum, student) => sum + student.total, 0);
    return {
      name,
      builders: members.length,
      points: Math.round(points * 10) / 10,
      average: members.length ? Math.round((points / members.length) * 10) / 10 : 0,
      leader: members[0] ? { name: members[0].name, total: members[0].total } : null,
    };
  }).filter((track) => track.builders > 0);

  return {
    demo,
    cohort: config.cohort,
    generatedAt: new Date().toISOString(),
    attendancePoints: config.attendancePoints,
    totalSessions: config.sessions.length,
    stats: {
      builders,
      sessionsHeld: sessions.filter((session) => session.recorded).length,
      totalSessions: config.sessions.length,
      checkins,
      averagePoints: builders ? Math.round((totalPoints / builders) * 10) / 10 : 0,
      topScore: students.length ? students[0].total : 0,
      topName: students.length ? students[0].name : '',
    },
    sessions,
    tracks,
    students,
    warnings: demo ? [] : warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Demo data (for previewing the page design)                          */
/* ------------------------------------------------------------------ */

function buildDemo(config) {
  const names = [
    ['Ibrahim Yusuf', 'Hardware'], ['Ayomide Adebayo', 'Hardware'], ['Fatima Sani', 'Hardware'],
    ['Chinedu Eze', 'Hardware'], ['Zainab Lawal', 'Hardware'], ['Olamide Ajayi', 'Hardware'],
    ['Musa Bello', 'Hardware'],
    ['Aisha Ibrahim', 'AI/ML'], ['Daniel Okoro', 'AI/ML'], ['Halima Abubakar', 'AI/ML'],
    ['Tobi Adeyemi', 'AI/ML'], ['Ruqayyah Bello', 'AI/ML'], ['Emmanuel Nwachukwu', 'AI/ML'],
    ['Khadijah Sulaiman', 'AI/ML'],
    ['Abdulrahman Musa', 'Product Design'], ['Precious Nwosu', 'Product Design'],
    ['Ifeoma Obi', 'Product Design'], ['Yusuf Aliyu', 'Product Design'],
    ['Temitope Balogun', 'Product Design'], ['Nneka Uche', 'Product Design'],
    ['Sodiq Aremu', 'Product Design'],
    ['Bilal Ogunleye', 'Web'], ['Grace Adeleke', 'Web'], ['Habeeb Raji', 'Web'],
    ['Peace Chukwu', 'Web'], ['Farhan Ola', 'Web'], ['Victory Eze', 'Web'], ['Saheed Lawal', 'Web'],
  ];

  let seed = 20261121;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const roster = names.map(([name, track]) => {
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;
    return {
      id: createHash('sha256').update(email).digest('hex').slice(0, 16),
      name,
      email,
      track,
    };
  });

  const attendance = new Map();
  for (const session of config.sessions.slice(0, 4)) {
    const ids = new Set();
    for (const builder of roster) if (random() < 0.74) ids.add(builder.id);
    attendance.set(session.id, ids);
  }

  const marks = new Map();
  for (const builder of roster) {
    marks.set(builder.id, {
      projects: Math.round(random() * 18),
      activeness: 5 * Math.round(random() * 4),
    });
  }

  return computePayload(config, roster, attendance, marks, { demo: true });
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

const config = loadConfig();
const roster = loadRoster();
const attendance = loadAttendance(new Set(config.sessions.map((session) => session.id)));
const marks = loadMarks();
const payload = computePayload(config, roster, attendance, marks);

writeFileSync(join(DATA, 'leaderboard.json'), `${JSON.stringify(payload, null, 2)}\n`);

mkdirSync(join(DATA, 'demo'), { recursive: true });
writeFileSync(
  join(DATA, 'demo', 'leaderboard.demo.json'),
  `${JSON.stringify(buildDemo(config), null, 2)}\n`,
);

console.log(
  `Leaderboard built: ${payload.stats.builders} builders, ` +
  `${payload.stats.sessionsHeld}/${payload.stats.totalSessions} sessions logged, ` +
  `${payload.stats.checkins} check-ins.`,
);
for (const warning of payload.warnings) console.log(`warning: ${warning}`);
console.log('Wrote data/leaderboard.json and data/demo/leaderboard.demo.json');

if (process.argv.includes('--strict') && payload.warnings.length) {
  console.error(`FATAL: ${payload.warnings.length} validation warning(s) with --strict.`);
  process.exit(1);
}

