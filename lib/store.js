/**
 * Storage for the attendance system.
 *
 * Production: Firebase Firestore (service account in FIREBASE_SERVICE_ACCOUNT
 * or FIREBASE_SERVICE_ACCOUNT_BASE64).
 * Local development: a JSON file at .data/db.json, so the API can be run and
 * tested without any cloud credentials.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const DATA_FILE = process.env.DATA_FILE || join(process.cwd(), '.data', 'db.json');
const HAS_CREDENTIALS = Boolean(
  process.env.FIREBASE_SERVICE_ACCOUNT
  || process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
  || process.env.GOOGLE_APPLICATION_CREDENTIALS,
);

export const storeMode = HAS_CREDENTIALS ? 'firestore' : 'file';

export class DuplicateAttendance extends Error {
  constructor() {
    super('already checked in');
    this.code = 'duplicate';
  }
}

/* ------------------------------------------------------------------ */
/* Firestore                                                           */
/* ------------------------------------------------------------------ */

let dbPromise = null;

function serviceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    return JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8'));
  }
  return null;
}

async function firestore() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const { initializeApp, cert, applicationDefault, getApps } = await import('firebase-admin/app');
      const { getFirestore } = await import('firebase-admin/firestore');
      const account = serviceAccount();
      const credential = account ? cert(account) : applicationDefault();
      const app = getApps()[0] || initializeApp({ credential });
      const db = getFirestore(app);
      db.settings({ ignoreUndefinedProperties: true });
      return db;
    })();
  }
  return dbPromise;
}

/* ------------------------------------------------------------------ */
/* Local JSON store                                                    */
/* ------------------------------------------------------------------ */

let queue = Promise.resolve();

function emptyDb() {
  return { students: {}, codes: {}, attendance: {}, marks: {} };
}

async function readDb() {
  try {
    const text = await readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(text);
    return { ...emptyDb(), ...parsed };
  } catch (error) {
    return emptyDb();
  }
}

async function writeDb(db) {
  await mkdir(dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
}

function fileMutation(mutator) {
  const run = queue.then(async () => {
    const db = await readDb();
    const result = await mutator(db);
    await writeDb(db);
    return result;
  });
  // Keep the chain alive when a mutation throws (duplicate check-in, etc.).
  queue = run.catch(() => {});
  return run;
}

/* ------------------------------------------------------------------ */
/* Students                                                            */
/* ------------------------------------------------------------------ */

export async function listStudents() {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return Object.values(db.students);
  }
  const db = await firestore();
  const snapshot = await db.collection('students').get();
  return snapshot.docs.map((doc) => doc.data());
}

export async function getStudent(id) {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return db.students[id] || null;
  }
  const db = await firestore();
  const doc = await db.collection('students').doc(id).get();
  return doc.exists ? doc.data() : null;
}

export async function upsertStudents(students) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      for (const student of students) db.students[student.id] = student;
      return students.length;
    });
  }

  const db = await firestore();
  let written = 0;
  for (let index = 0; index < students.length; index += 400) {
    const batch = db.batch();
    for (const student of students.slice(index, index + 400)) {
      batch.set(db.collection('students').doc(student.id), student, { merge: true });
    }
    await batch.commit();
    written += Math.min(400, students.length - index);
  }
  return written;
}

/* ------------------------------------------------------------------ */
/* Codes                                                               */
/* ------------------------------------------------------------------ */

export async function getCode(code) {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return db.codes[code] || null;
  }
  const db = await firestore();
  const doc = await db.collection('codes').doc(code).get();
  return doc.exists ? doc.data() : null;
}

export async function setCode(codeDoc) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      db.codes[codeDoc.code] = codeDoc;
      return codeDoc;
    });
  }
  const db = await firestore();
  await db.collection('codes').doc(codeDoc.code).set(codeDoc);
  return codeDoc;
}

export async function deleteCode(code) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      delete db.codes[code];
      return true;
    });
  }
  const db = await firestore();
  await db.collection('codes').doc(code).delete();
  return true;
}

export async function listCodes() {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return Object.values(db.codes);
  }
  const db = await firestore();
  const snapshot = await db.collection('codes').get();
  return snapshot.docs.map((doc) => doc.data());
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

export function attendanceId(sessionId, track, studentId) {
  return `${sessionId}__${track.replace(/[^a-z0-9]/gi, '').toLowerCase()}__${studentId}`;
}

export async function createAttendance(record) {
  const id = attendanceId(record.sessionId, record.track, record.studentId);

  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      if (db.attendance[id]) throw new DuplicateAttendance();
      db.attendance[id] = { ...record, id };
      return db.attendance[id];
    });
  }

  const db = await firestore();
  try {
    await db.collection('attendance').doc(id).create({ ...record, id });
    return { ...record, id };
  } catch (error) {
    if (error.code === 6 || /ALREADY_EXISTS/.test(String(error.message))) throw new DuplicateAttendance();
    throw error;
  }
}

export async function listAttendance() {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return Object.values(db.attendance);
  }
  const db = await firestore();
  const snapshot = await db.collection('attendance').get();
  return snapshot.docs.map((doc) => doc.data());
}

export async function attendanceForStudent(studentId) {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return Object.values(db.attendance).filter((record) => record.studentId === studentId);
  }
  const db = await firestore();
  const snapshot = await db.collection('attendance').where('studentId', '==', studentId).get();
  return snapshot.docs.map((doc) => doc.data());
}

/* ------------------------------------------------------------------ */
/* Marks                                                               */
/* ------------------------------------------------------------------ */

export async function getMarks() {
  if (!HAS_CREDENTIALS) {
    const db = await readDb();
    return db.marks;
  }
  const db = await firestore();
  const snapshot = await db.collection('marks').get();
  const marks = {};
  for (const doc of snapshot.docs) marks[doc.id] = doc.data();
  return marks;
}

export async function saveMarks(entries) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      for (const entry of entries) {
        db.marks[entry.id] = { projects: entry.projects, activeness: entry.activeness };
      }
      return entries.length;
    });
  }

  const db = await firestore();
  let written = 0;
  for (let index = 0; index < entries.length; index += 400) {
    const batch = db.batch();
    for (const entry of entries.slice(index, index + 400)) {
      batch.set(
        db.collection('marks').doc(entry.id),
        { projects: entry.projects, activeness: entry.activeness },
        { merge: true },
      );
    }
    await batch.commit();
    written += Math.min(400, entries.length - index);
  }
  return written;
}

/* ------------------------------------------------------------------ */
/* Removing a student                                                  */
/* ------------------------------------------------------------------ */

export async function deleteStudent(id) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      const existed = Boolean(db.students[id]);
      delete db.students[id];
      return existed;
    });
  }
  const db = await firestore();
  await db.collection('students').doc(id).delete();
  return true;
}

export async function deleteMarksForStudent(id) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      delete db.marks[id];
      return true;
    });
  }
  const db = await firestore();
  await db.collection('marks').doc(id).delete();
  return true;
}

export async function deleteAttendanceForStudent(studentId) {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      let removed = 0;
      for (const [key, record] of Object.entries(db.attendance)) {
        if (record.studentId === studentId) {
          delete db.attendance[key];
          removed += 1;
        }
      }
      return removed;
    });
  }

  const db = await firestore();
  const snapshot = await db.collection('attendance').where('studentId', '==', studentId).get();
  let removed = 0;
  for (let index = 0; index < snapshot.docs.length; index += 400) {
    const batch = db.batch();
    for (const doc of snapshot.docs.slice(index, index + 400)) {
      batch.delete(doc.ref);
      removed += 1;
    }
    await batch.commit();
  }
  return removed;
}

/* ------------------------------------------------------------------ */
/* Clearing the whole cohort                                           */
/* ------------------------------------------------------------------ */

export async function clearCohort() {
  if (!HAS_CREDENTIALS) {
    return fileMutation((db) => {
      const counts = {
        students: Object.keys(db.students).length,
        attendance: Object.keys(db.attendance).length,
        marks: Object.keys(db.marks).length,
      };
      db.students = {};
      db.attendance = {};
      db.marks = {};
      return counts;
    });
  }

  const db = await firestore();
  const counts = { students: 0, attendance: 0, marks: 0 };

  for (const name of ['students', 'attendance', 'marks']) {
    const snapshot = await db.collection(name).get();
    counts[name] = snapshot.size;

    for (let index = 0; index < snapshot.docs.length; index += 400) {
      const batch = db.batch();
      for (const doc of snapshot.docs.slice(index, index + 400)) batch.delete(doc.ref);
      await batch.commit();
    }
  }

  return counts;
}
