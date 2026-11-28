/**
 * Local API server that mimics the Vercel functions, for development only.
 *   TEACHER_KEY=dev node scripts/dev-api.mjs
 * Uses the file store unless Firebase credentials are set.
 */
import http from 'node:http';
import checkin from '../api/checkin.js';
import status from '../api/status.js';
import leaderboard from '../api/leaderboard.js';
import teacherCode from '../api/teacher/code.js';
import teacherClose from '../api/teacher/close.js';
import teacherState from '../api/teacher/state.js';
import teacherRoster from '../api/teacher/roster.js';
import teacherMarks from '../api/teacher/marks.js';

const PORT = Number(process.env.PORT || 3000);

const routes = new Map([
  ['/api/checkin', checkin],
  ['/api/status', status],
  ['/api/leaderboard', leaderboard],
  ['/api/teacher/code', teacherCode],
  ['/api/teacher/close', teacherClose],
  ['/api/teacher/state', teacherState],
  ['/api/teacher/roster', teacherRoster],
  ['/api/teacher/marks', teacherMarks],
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
      res.end(JSON.stringify({ error: 'Server error', detail: error.message }));
    } else {
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(`dev api on http://localhost:${PORT}`);
  console.log(`teacher key: ${process.env.TEACHER_KEY ? 'set' : 'NOT set (admin routes are open)'}`);
});
