import { checkTeacher, cors, send, sendStoreError } from '../../lib/http.js';
import { listAttendance, listCodes, listStudents } from '../../lib/store.js';
import { sessionById } from '../../lib/sessions.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' });
  if (!checkTeacher(req, res)) return;

  try {
    const [codes, students, attendance] = await Promise.all([
      listCodes(),
      listStudents(),
      listAttendance(),
    ]);

    const counts = new Map();
    for (const record of attendance) {
      const key = `${record.sessionId}__${record.track}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const now = Date.now();
    const open = codes
      .filter((record) => record.active !== false && (!record.expiresAt || Date.parse(record.expiresAt) > now))
      .map((record) => {
        const session = sessionById(record.sessionId);
        return {
          code: record.code,
          sessionId: record.sessionId,
          label: session ? session.label : record.sessionId,
          date: session ? session.date : null,
          track: record.track,
          expiresAt: record.expiresAt,
          checkins: counts.get(`${record.sessionId}__${record.track}`) || 0,
        };
      })
      .sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.track.localeCompare(b.track));

    return send(res, 200, {
      students: students.length,
      codes: open,
      now: new Date().toISOString(),
    });
  } catch (error) {
    console.error('teacher state failed:', error);
    return sendStoreError(res, error);
  }
}
