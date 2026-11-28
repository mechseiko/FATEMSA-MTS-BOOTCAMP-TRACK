import { checkTeacher, cors, normalizeCode, readBody, send } from '../../lib/http.js';
import { deleteCode, getCode, listCodes, setCode } from '../../lib/store.js';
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

  const code = normalizeCode(body.code);
  if (code.length < 4 || code.length > 8) {
    return send(res, 400, { error: 'The code should be 4 to 8 letters or numbers.' });
  }

  const hours = Math.min(12, Math.max(0.25, Number(body.hours) || 3));
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

  const existing = await getCode(code);
  const existingLive = existing && existing.active !== false
    && (!existing.expiresAt || Date.parse(existing.expiresAt) > Date.now());

  if (existingLive && (existing.sessionId !== session.id || existing.track !== track)) {
    return send(res, 409, {
      error: `That code is already open for ${existing.track} Â· ${existing.sessionId}. Pick another code.`,
    });
  }

  // Only one live code per session + track: retire the previous one.
  const codes = await listCodes();
  const now = Date.now();
  for (const record of codes) {
    const live = record.active !== false && (!record.expiresAt || Date.parse(record.expiresAt) > now);
    if (live && record.sessionId === session.id && record.track === track && record.code !== code) {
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

