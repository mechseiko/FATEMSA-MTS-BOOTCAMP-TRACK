import { checkTeacher, cors, readBody, send, sendStoreError } from '../../lib/http.js';
import { clearCohort } from '../../lib/store.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body with the confirmation.' });
  }

  if (String(body.confirm || '') !== 'DELETE') {
    return send(res, 400, { error: 'Type DELETE to confirm removing the whole roster.' });
  }

  try {
    const counts = await clearCohort();
    return send(res, 200, {
      cleared: true,
      students: counts.students,
      attendance: counts.attendance,
      marks: counts.marks,
    });
  } catch (error) {
    console.error('clear roster failed:', error);
    return sendStoreError(res, error);
  }
}
