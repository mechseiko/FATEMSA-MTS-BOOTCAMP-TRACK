import { checkTeacher, cors, readBody, send, sendStoreError } from '../../lib/http.js';
import {
  deleteAttendanceForStudent,
  deleteMarksForStudent,
  deleteStudent,
  getStudent,
} from '../../lib/store.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (!checkTeacher(req, res)) return;

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'Send a JSON body with the student id.' });
  }

  const id = String(body.id || '').toLowerCase();
  if (!/^[a-f0-9]{8,64}$/.test(id)) {
    return send(res, 400, { error: 'That is not a valid student id.' });
  }

  try {
    const student = await getStudent(id);
    if (!student) return send(res, 404, { error: 'That student is no longer on the roster.' });

    const attendance = await deleteAttendanceForStudent(id);
    await deleteMarksForStudent(id);
    await deleteStudent(id);

    return send(res, 200, {
      removed: true,
      name: student.name,
      track: student.track,
      attendance,
    });
  } catch (error) {
    console.error('remove student failed:', error);
    return sendStoreError(res, error);
  }
}
