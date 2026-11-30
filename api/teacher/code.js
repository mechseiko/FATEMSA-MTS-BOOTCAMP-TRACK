import { randomInt } from 'node:crypto';
import { checkTeacher, cors, readBody, send } from '../../lib/http.js';
import { deleteCode, listCodes, setCode } from '../../lib/store.js';
import { sessionById, TRACKS } from '../../lib/sessions.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body.' });
  }

  const session = sessionById(body.sessionId);
  if (!session) return send(res, 400, { error: 'Pick a session first.' });

  const track = String(body.track || '');
  if (!TRACKS.includes(track) && track !== 'ALL') {
    return send(res, 400, { error: 'Pick one of the four tracks.' });
  }

  const hours = Math.min(12, Math.max(0.25, Number(body.hours) || 3));
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  const now = Date.now();

  const codes = await listCodes();
  const live = codes.filter((record) => record.active !== false
    && (!record.expiresAt || Date.parse(record.expiresAt) > now));
  const taken = new Set(live.map((record) => record.code));

  // 6-digit numeric code, never the same as another live code.
  let code = '';
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = String(randomInt(100000, 1000000));
    if (!taken.has(candidate)) {
      code = candidate;
      break;
    }
  }
  if (!code) return send(res, 503, { error: 'Could not allocate a code. Try again.' });

  // Only one live code per session + track: retire the previous one.
  for (const record of live) {
    if (record.sessionId === session.id && record.track === track) {
      await deleteCode(record.code);
    }
  }

  const record = {
    code,
    sessionId: session.id,
    label: session.label,
    date: session.date,
    track,
    openedAt: new Date().toISOString(),
    expiresAt,
    active: true,
  };
  await setCode(record);

  return send(res, 200, record);
}
