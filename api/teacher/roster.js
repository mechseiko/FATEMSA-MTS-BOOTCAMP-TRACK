import { checkTeacher, cors, hashEmail, readBody, send } from '../../lib/http.js';
import { upsertStudents } from '../../lib/store.js';
import { parseRoster } from '../../lib/csv.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body with the CSV text.' });
  }

  const csv = String(body.csv || '');
  if (!csv.trim()) return send(res, 400, { error: 'Paste the admissions CSV first.' });

  const { entries, problems } = parseRoster(csv);
  if (!entries.length) {
    return send(res, 400, { error: problems[0] || 'No usable rows in that CSV.', problems });
  }
  if (entries.length > 2000) {
    return send(res, 400, { error: 'That is more than 2000 rows. Split the list.' });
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

