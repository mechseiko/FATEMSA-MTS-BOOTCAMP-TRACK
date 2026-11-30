import { checkTeacher, cors, hashEmail, readBody, send } from '../../lib/http.js';
import { upsertStudents } from '../../lib/store.js';
import { parseRoster } from '../../lib/csv.js';
import { normalizeTrack, TRACKS } from '../../lib/sessions.js';

const MAX_PER_REQUEST = 1000;

function nameFromEmail(email) {
  const local = String(email).split('@')[0] || 'Builder';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 80) || 'Builder';
}

function normalizeEntries(list) {
  const problems = [];
  const entries = [];
  const seen = new Set();

  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      problems.push(`Item ${index + 1}: not an object.`);
      return;
    }

    const email = String(item.email || item.Email || item.mail || '').trim().toLowerCase();
    const rawName = String(item.name || item.Name || item.fullName || item.full_name || '').trim();
    const rawTrack = item.track || item.Track || item.cohortTrack || item.cohort_track || '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      problems.push(`Item ${index + 1}: "${email || 'missing email'}" is not an email.`);
      return;
    }
    if (seen.has(email)) {
      problems.push(`Item ${index + 1}: ${email} appears twice.`);
      return;
    }

    let track = normalizeTrack(rawTrack);
    if (!TRACKS.includes(track)) {
      problems.push(`Item ${index + 1}: unknown track "${rawTrack}", listed as Unassigned.`);
      track = 'Unassigned';
    }

    seen.add(email);
    entries.push({ email, name: rawName || nameFromEmail(email), track });
  });

  return { entries, problems };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body with students, json or csv.' });
  }

  let entries;
  let problems = [];

  if (Array.isArray(body.students)) {
    ({ entries, problems } = normalizeEntries(body.students));
  } else if (typeof body.json === 'string' && body.json.trim()) {
    let parsed;
    try {
      parsed = JSON.parse(body.json);
    } catch (error) {
      return send(res, 400, { error: 'That file is not valid JSON.' });
    }
    const list = Array.isArray(parsed) ? parsed : parsed?.students;
    if (!Array.isArray(list)) {
      return send(res, 400, { error: 'JSON must be a list of students or { "students": [...] }.' });
    }
    ({ entries, problems } = normalizeEntries(list));
  } else if (typeof body.csv === 'string' && body.csv.trim()) {
    ({ entries, problems } = parseRoster(body.csv));
    entries = entries.map((entry) => {
      let track = entry.track;
      if (!TRACKS.includes(track)) {
        problems.push(`${entry.email}: unknown track "${track}", listed as Unassigned.`);
        track = 'Unassigned';
      }
      return { ...entry, track, name: entry.name || nameFromEmail(entry.email) };
    });
  } else {
    return send(res, 400, { error: 'Paste a CSV, upload a JSON file, or send a students array.' });
  }

  if (!entries.length) {
    return send(res, 400, { error: problems[0] || 'No usable rows.', problems: problems.slice(0, 10) });
  }
  if (entries.length > MAX_PER_REQUEST) {
    return send(res, 400, {
      error: `Send at most ${MAX_PER_REQUEST} students per request. The tutor page splits large files automatically.`,
    });
  }

  const students = entries.map((entry) => ({
    id: hashEmail(entry.email),
    name: entry.name,
    track: entry.track,
  }));

  await upsertStudents(students);

  const tracks = {};
  for (const student of students) tracks[student.track] = (tracks[student.track] || 0) + 1;

  return send(res, 200, {
    imported: students.length,
    tracks,
    problems: problems.slice(0, 10),
  });
}
