import { cors, send } from '../lib/http.js';
import { COHORT, SESSIONS, TRACKS } from '../lib/sessions.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' });

  return send(res, 200, {
    cohort: COHORT,
    tracks: TRACKS,
    sessions: SESSIONS,
  });
}
