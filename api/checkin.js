import { cors, hashEmail, isEmail, normalizeCode, normalizeEmail, readBody, send } from '../lib/http.js';
import { attendanceForStudent, createAttendance, DuplicateAttendance, getCode, getMarks, getStudent } from '../lib/store.js';
import { ATTENDANCE_POINTS, COHORT, sessionById } from '../lib/sessions.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    return send(res, 400, { status: 'error', message: 'Send a JSON body with email and code.' });
  }

  const email = normalizeEmail(body.email);
  const code = normalizeCode(body.code);

  if (!isEmail(email)) {
    return send(res, 400, { status: 'error', message: 'Enter the email address you registered with.' });
  }
  if (code.length < 4) {
    return send(res, 400, { status: 'error', message: 'Enter the class code your TA shared.' });
  }

  const codeDoc = await getCode(code);
  if (!codeDoc || codeDoc.active === false) {
    return send(res, 403, {
      status: 'error',
      message: 'That code is not active. Check the code your TA shared in the Meet chat.',
    });
  }
  if (codeDoc.expiresAt && Date.parse(codeDoc.expiresAt) < Date.now()) {
    return send(res, 410, {
      status: 'error',
      message: 'That code has expired. Ask your TA for the current code.',
    });
  }

  const student = await getStudent(hashEmail(email));
  if (!student) {
    return send(res, 403, {
      status: 'error',
      message: 'That email is not on the admitted list. Use the address you registered with.',
    });
  }

  const track = codeDoc.track === 'ALL' ? student.track : codeDoc.track;
  if (codeDoc.track !== 'ALL' && codeDoc.track !== student.track) {
    return send(res, 403, {
      status: 'error',
      message: `That code is for the ${codeDoc.track} track. Use the code your track lead shared.`,
    });
  }

  const session = sessionById(codeDoc.sessionId);
  if (!session) {
    return send(res, 500, { status: 'error', message: 'That session is no longer on the calendar.' });
  }

  try {
    await createAttendance({
      sessionId: session.id,
      track,
      studentId: student.id,
      code,
      at: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof DuplicateAttendance) {
      return send(res, 409, {
        status: 'error',
        message: `You are already checked in for ${session.label}.`,
      });
    }
    throw error;
  }

  const attendance = await attendanceForStudent(student.id);
  const marks = await getMarks();
  const mark = marks[student.id] || {};
  const total = Math.round((
    attendance.length * ATTENDANCE_POINTS
    + (Number(mark.projects) || 0)
    + (Number(mark.activeness) || 0)
  ) * 10) / 10;

  return send(res, 200, {
    status: 'success',
    message: `Checked in for ${session.label}. +${ATTENDANCE_POINTS} points.`,
    session: { id: session.id, label: session.label, date: session.date },
    points: ATTENDANCE_POINTS,
    total,
    cohort: COHORT,
  });
}
