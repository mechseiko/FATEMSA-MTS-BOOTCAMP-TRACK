/**
 * Standalone API server.
 *
 * This is the same code the Vercel functions run, mounted on a plain Node HTTP
 * server so it can also run on Render (or locally):
 *
 *   TUTOR_KEY=dev node server.mjs
 *
 * Storage: Firebase Firestore when FIREBASE_SERVICE_ACCOUNT_BASE64 (or
 * FIREBASE_SERVICE_ACCOUNT) is set, otherwise the local .data/db.json file.
 */
import http from 'node:http';
import checkin from './api/checkin.js';
import status from './api/status.js';
import leaderboard from './api/leaderboard.js';
import sessions from './api/sessions.js';
import teacherCode from './api/teacher/code.js';
import teacherClose from './api/teacher/close.js';
import teacherState from './api/teacher/state.js';
import teacherRoster from './api/teacher/roster.js';
import teacherMarks from './api/teacher/marks.js';
import teacherRemoveStudent from './api/teacher/remove-student.js';
import teacherClearRoster from './api/teacher/clear-roster.js';
import { storeMode } from './lib/store.js';

const PORT = Number(process.env.PORT || 3000);

const routes = new Map([
  ['/api/checkin', checkin],
  ['/api/status', status],
  ['/api/leaderboard', leaderboard],
  ['/api/sessions', sessions],
  ['/api/teacher/code', teacherCode],
  ['/api/teacher/close', teacherClose],
  ['/api/teacher/state', teacherState],
  ['/api/teacher/roster', teacherRoster],
  ['/api/teacher/marks', teacherMarks],
  ['/api/teacher/remove-student', teacherRemoveStudent],
  ['/api/teacher/clear-roster', teacherClearRoster],
  ['/api/health', async (req, res) => {
    res.statusCode = 200;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: true, store: storeMode, time: new Date().toISOString() }));
  }],
]);

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '') || '/';
  const handler = routes.get(path);

  if (!handler) {
    res.statusCode = 404;
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ error: 'Not found', routes: [...routes.keys()] }));
  }

  if (req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    if (text) {
      try {
        req.body = JSON.parse(text);
      } catch (error) {
        res.statusCode = 400;
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify({ error: 'Invalid JSON body' }));
      }
    } else {
      req.body = {};
    }
  }

  try {
    await handler(req, res);
  } catch (error) {
    console.error('handler failed:', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'Server error' }));
    } else {
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(`MTS check-in API on :${PORT} (store: ${storeMode})`);
  console.log(`tutor key: ${process.env.TUTOR_KEY ? 'set' : 'NOT set (teacher routes are open)'}`);
});
