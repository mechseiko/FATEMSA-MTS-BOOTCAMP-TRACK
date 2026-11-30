import { cors, send, sendStoreError } from '../lib/http.js';
import { getMarks, listAttendance, listStudents } from '../lib/store.js';
import { buildLeaderboard } from '../lib/score.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' });

  try {
    const [students, attendance, marks] = await Promise.all([
      listStudents(),
      listAttendance(),
      getMarks(),
    ]);

    return send(res, 200, buildLeaderboard({ students, attendance, marks }));
  } catch (error) {
    console.error('leaderboard failed:', error);
    return sendStoreError(res, error);
  }
}
