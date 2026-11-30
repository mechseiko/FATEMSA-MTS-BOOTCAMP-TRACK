import { cors, send, sendStoreError } from '../lib/http.js';
import { listCodes } from '../lib/store.js';
import { COHORT, sessionById } from '../lib/sessions.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' });

  try {
    const codes = await listCodes();
    const now = Date.now();

    const open = codes
      .filter((record) => record.active !== false && (!record.expiresAt || Date.parse(record.expiresAt) > now))
      .map((record) => {
        const session = sessionById(record.sessionId);
        return {
          sessionId: record.sessionId,
          label: session ? session.label : record.sessionId,
          date: session ? session.date : null,
          track: record.track,
          expiresAt: record.expiresAt,
        };
      });

    return send(res, 200, { cohort: COHORT, open });
  } catch (error) {
    console.error('status failed:', error);
    return sendStoreError(res, error);
  }
}
