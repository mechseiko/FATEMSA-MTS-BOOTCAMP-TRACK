import { createHash } from 'node:crypto';

export function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function cors(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type,x-teacher-key');
  res.setHeader('access-control-max-age', '86400');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error('body too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
export const normalizeCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const hashEmail = (email) => createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 16);

export function sendStoreError(res, error) {
  const notFound = error?.code === 5 || /NOT_FOUND/.test(String(error?.message));
  send(res, notFound ? 503 : 500, {
    error: notFound
      ? 'Firestore database not found. In Firebase, create a Firestore (Native mode) database named "(default)" in the same project as the service account, then redeploy.'
      : 'Server error.',
  });
}

/**
 * A shared teacher key, not user accounts. If TEACHER_KEY is unset the admin
 * routes stay open, which is only meant for local development.
 */
export function checkTeacher(req, res) {
  const key = process.env.TEACHER_KEY;
  if (!key) return true;

  const supplied = String(req.headers['x-teacher-key'] || '');
  if (supplied.length === key.length && supplied === key) return true;

  send(res, 401, { error: 'Wrong teacher key.' });
  return false;
}
