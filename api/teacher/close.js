import { checkTeacher, cors, normalizeCode, readBody, send } from '../../lib/http.js';
import { deleteCode, getCode } from '../../lib/store.js';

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

  const code = normalizeCode(body.code);
  const record = await getCode(code);
  if (!record) return send(res, 404, { error: 'That code is not open.' });

  await deleteCode(code);
  return send(res, 200, { code, closed: true });
}

