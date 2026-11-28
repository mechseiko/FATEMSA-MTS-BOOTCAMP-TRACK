import { normalizeTrack } from './sessions.js';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') { field += '"'; index += 1; } else { quoted = false; }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',' || char === '\t') {
      row.push(field); field = '';
    } else if (char === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/**
 * Accepts `email,name,track` with or without a header, in any column order when
 * a header is present. Returns clean entries plus a short list of problems.
 */
export function parseRoster(text) {
  const rows = parseCsv(String(text || ''))
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.length && cells.some(Boolean))
    .filter((cells) => !cells[0].startsWith('#'));

  if (!rows.length) return { entries: [], problems: ['No rows found.'] };

  let columns = { email: 0, name: 1, track: 2 };
  const header = rows[0].map((cell) => cell.toLowerCase());
  const looksLikeHeader = !rows[0].some((cell) => cell.includes('@'))
    && (header.some((cell) => cell.includes('mail')) || header.includes('name') || header.includes('track'));

  if (looksLikeHeader) {
    const email = header.findIndex((cell) => cell.includes('mail'));
    const name = header.findIndex((cell) => cell.includes('name'));
    const track = header.findIndex((cell) => cell.includes('track'));
    if (email === -1 || name === -1 || track === -1) {
      return { entries: [], problems: ['The header needs email, name and track columns.'] };
    }
    columns = { email, name, track };
    rows.shift();
  }

  const problems = [];
  const entries = [];
  const seen = new Set();

  for (const [index, cells] of rows.entries()) {
    const email = String(cells[columns.email] || '').trim().toLowerCase();
    const name = String(cells[columns.name] || '').trim();
    const track = normalizeTrack(cells[columns.track]);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      problems.push(`Row ${index + 1}: "${cells[columns.email] || ''}" is not an email.`);
      continue;
    }
    if (!name) {
      problems.push(`Row ${index + 1}: ${email} has no name.`);
      continue;
    }
    if (seen.has(email)) {
      problems.push(`Row ${index + 1}: ${email} appears twice.`);
      continue;
    }
    seen.add(email);
    entries.push({ email, name, track });
  }

  return { entries, problems };
}
