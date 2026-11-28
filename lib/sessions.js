/**
 * The 12 sessions of the bootcamp. The public page gets the same list from the
 * leaderboard payload; this copy is what the API validates codes against.
 */
export const COHORT = "MTS Bootcamp '26";
export const ATTENDANCE_POINTS = 3;

export const SESSIONS = [
  { id: 'W1_SAT', week: 1, label: 'Week 1 - Saturday', short: 'W1 Sat', date: '2026-11-21' },
  { id: 'W1_SUN', week: 1, label: 'Week 1 - Sunday', short: 'W1 Sun', date: '2026-11-22' },
  { id: 'W2_SAT', week: 2, label: 'Week 2 - Saturday', short: 'W2 Sat', date: '2026-11-28' },
  { id: 'W2_SUN', week: 2, label: 'Week 2 - Sunday', short: 'W2 Sun', date: '2026-11-29' },
  { id: 'W3_SAT', week: 3, label: 'Week 3 - Saturday', short: 'W3 Sat', date: '2026-12-05' },
  { id: 'W3_SUN', week: 3, label: 'Week 3 - Sunday', short: 'W3 Sun', date: '2026-12-06' },
  { id: 'W4_SAT', week: 4, label: 'Week 4 - Saturday', short: 'W4 Sat', date: '2026-12-12' },
  { id: 'W4_SUN', week: 4, label: 'Week 4 - Sunday', short: 'W4 Sun', date: '2026-12-13' },
  { id: 'W5_SAT', week: 5, label: 'Week 5 - Saturday', short: 'W5 Sat', date: '2026-12-19' },
  { id: 'W5_SUN', week: 5, label: 'Week 5 - Sunday', short: 'W5 Sun', date: '2026-12-20' },
  { id: 'W6_SAT', week: 6, label: 'Week 6 - Saturday', short: 'W6 Sat', date: '2026-12-26' },
  { id: 'W6_SUN', week: 6, label: 'Week 6 - Sunday', short: 'W6 Sun', date: '2026-12-27' },
];

export const TRACKS = ['Hardware', 'AI/ML', 'Product Design', 'Web'];

const TRACK_ALIASES = {
  hardware: 'Hardware', 'hardware & iot': 'Hardware', 'hardware and iot': 'Hardware', iot: 'Hardware',
  'ai/ml': 'AI/ML', ai: 'AI/ML', aiml: 'AI/ML', ml: 'AI/ML', 'ai & machine learning': 'AI/ML', 'machine learning': 'AI/ML',
  'product design': 'Product Design', 'product design (cad)': 'Product Design', product: 'Product Design', cad: 'Product Design',
  web: 'Web', 'web & software': 'Web', software: 'Web',
};

export function normalizeTrack(raw) {
  const value = String(raw || '').trim();
  const key = value.toLowerCase().replace(/\s+/g, ' ');
  if (!key) return 'Unassigned';
  return TRACK_ALIASES[key] || value;
}

export const sessionById = (id) => SESSIONS.find((session) => session.id === id) || null;
