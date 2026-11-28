import { checkTeacher, cors, readBody, send } from '../../lib/http.js';
import { saveMarks } from '../../lib/store.js';

const clamp = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(Math.min(999, number) * 10) / 10;
};

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body with entries.' });
  }

  const entries = Array.isArray(body.entries) ? body.entries : [];
  if (!entries.length) return send(res, 400, { error: 'No marks to save.' });
  if (entries.length > 2000) return send(res, 400, { error: 'Too many entries in one save.' });

  const clean = entries
    .filter((entry) => entry && typeof entry.id === 'string' && /^[a-f0-9]{8,64}$/.test(entry.id.toLowerCase()))
    .map((entry) => ({
      id: entry.id.toLowerCase(),
      projects: clamp(entry.projects),
      activeness: clamp(entry.activeness),
    }));

  if (!clean.length) return send(res, 400, { error: 'No valid student ids in that save.' });

  const written = await saveMarks(clean);
  return send(res, 200, { saved: written });
}

