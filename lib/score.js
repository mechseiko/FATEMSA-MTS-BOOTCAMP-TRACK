import { ATTENDANCE_POINTS, COHORT, SESSIONS, TRACKS } from './sessions.js';

/**
 * Turns the stored rows into the payload the leaderboard page already knows how
 * to render. Same shape as the old build script, so the page did not change.
 */
export function buildLeaderboard({ students, attendance, marks, demo = false }) {
  const byId = new Map();

  const rows = students.map((student) => {
    const row = {
      id: student.id,
      name: student.name,
      track: student.track,
      sessions: [],
      attendanceCount: 0,
      attendancePts: 0,
      projectPts: 0,
      activenessPts: 0,
      total: 0,
      rank: 0,
    };
    byId.set(student.id, row);
    return row;
  });

  const sessionOrder = new Map(SESSIONS.map((session, index) => [session.id, index]));
  const sessionCheckins = new Map();

  for (const record of attendance) {
    const row = byId.get(record.studentId);
    if (!row) continue;
    if (!sessionOrder.has(record.sessionId)) continue;
    if (row.sessions.includes(record.sessionId)) continue;
    row.sessions.push(record.sessionId);
    sessionCheckins.set(record.sessionId, (sessionCheckins.get(record.sessionId) || 0) + 1);
  }

  for (const row of rows) {
    row.sessions.sort((a, b) => (sessionOrder.get(a) ?? 0) - (sessionOrder.get(b) ?? 0));
    row.attendanceCount = row.sessions.length;
    row.attendancePts = row.attendanceCount * ATTENDANCE_POINTS;

    const mark = marks[row.id] || {};
    row.projectPts = Number(mark.projects) || 0;
    row.activenessPts = Number(mark.activeness) || 0;
    row.total = Math.round((row.attendancePts + row.projectPts + row.activenessPts) * 10) / 10;
  }

  rows.sort(
    (a, b) =>
      b.total - a.total
      || b.attendancePts - a.attendancePts
      || b.projectPts - a.projectPts
      || a.name.localeCompare(b.name),
  );
  rows.forEach((row, index) => { row.rank = index + 1; });

  const sessions = SESSIONS.map((session) => ({
    id: session.id,
    label: session.label,
    short: session.short,
    date: session.date,
    week: session.week,
    recorded: sessionCheckins.has(session.id),
    checkins: sessionCheckins.get(session.id) || 0,
  }));

  const builders = rows.length;
  const totalPoints = rows.reduce((sum, row) => sum + row.total, 0);
  const checkins = sessions.reduce((sum, session) => sum + session.checkins, 0);

  const trackNames = TRACKS.concat(
    [...new Set(rows.map((row) => row.track))].filter((track) => !TRACKS.includes(track)),
  );

  const tracks = trackNames
    .map((name) => {
      const members = rows.filter((row) => row.track === name);
      const points = members.reduce((sum, row) => sum + row.total, 0);
      return {
        name,
        builders: members.length,
        points: Math.round(points * 10) / 10,
        average: members.length ? Math.round((points / members.length) * 10) / 10 : 0,
        leader: members[0] ? { name: members[0].name, total: members[0].total } : null,
      };
    })
    .filter((track) => track.builders > 0);

  return {
    demo,
    cohort: COHORT,
    generatedAt: new Date().toISOString(),
    attendancePoints: ATTENDANCE_POINTS,
    totalSessions: SESSIONS.length,
    stats: {
      builders,
      sessionsHeld: sessions.filter((session) => session.recorded).length,
      totalSessions: SESSIONS.length,
      checkins,
      averagePoints: builders ? Math.round((totalPoints / builders) * 10) / 10 : 0,
      topScore: rows.length ? rows[0].total : 0,
      topName: rows.length ? rows[0].name : '',
    },
    sessions,
    tracks,
    students: rows,
    warnings: [],
  };
}
