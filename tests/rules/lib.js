// Shared helpers for the rules tests. Everything talks to the local emulator only.
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const F = require('firebase/firestore');
F.setLogLevel('silent');

const HOST = '127.0.0.1';
const PORT = 8181;
const rulesFile = process.env.RULES || path.join(__dirname, '..', '..', 'firebase', 'firestore.rules');

async function makeEnv(projectId, file = rulesFile) {
  if (!projectId.startsWith('demo-')) throw new Error('Only demo projects are allowed');
  return initializeTestEnvironment({
    projectId,
    firestore: { host: HOST, port: PORT, rules: fs.readFileSync(file, 'utf8') },
  });
}

const results = [];
let only = process.env.ONLY;
async function test(id, name, fn) {
  if (only && !id.startsWith(only)) return;
  try {
    const n = await fn();
    results.push({ id, ok: true });
    console.log(`PASS ${id} ${name}${typeof n === 'number' ? ` (${n} checks)` : ''}`);
  } catch (e) {
    results.push({ id, ok: false });
    console.log(`FAIL ${id} ${name}\n     ${String(e.message).split('\n').slice(0, 4).join('\n     ')}`);
  }
}
const summary = () => {
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length} passed, ${bad.length} failed${bad.length ? ': ' + bad.map((b) => b.id).join(', ') : ''}`);
  return bad.length;
};

/** The write or read must succeed. */
async function yes(p, label) {
  try { return await p; } catch (e) { throw new Error(`should be ALLOWED but was refused: ${label}\n${e.message}`); }
}
/** It must be refused by the rules, not fail for some other reason. */
async function no(p, label) {
  let done = false;
  try { await p; done = true; } catch (e) {
    if (e.code !== 'permission-denied') throw new Error(`failed for another reason (${e.code}): ${label}\n${e.message}`);
  }
  if (done) throw new Error(`should be REFUSED but was allowed: ${label}`);
}
const eq = (a, b, label) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${label}: got ${x}, expected ${y}`);
};

let seq = 0;
const newId = (p = 'x') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

const D = {
  profile: (o = {}) => ({ name: 'Test', email: null, photoURL: null, photoPublicId: null, theme: 'light', createdAt: Date.now(), ...o }),
  task: (o = {}) => ({
    title: 'Sample task', description: '', priority: 'medium', category: 'work', dueAt: Date.now(), hasTime: true,
    completed: false, completedAt: null, imageUrl: null, imagePublicId: null, createdAt: Date.now(), ...o,
  }),
  event: (o = {}) => ({ title: 'E', startAt: Date.now(), durationMins: 60, location: '', color: 'primary', createdAt: Date.now(), ...o }),
  goal: (o = {}) => ({ title: 'G', icon: 'flag', color: 'primary', steps: [{ id: 'a', title: 's', done: false }], createdAt: Date.now(), ...o }),
  note: (o = {}) => ({
    content: 'N', color: 'primary', format: { bold: false, italic: false, underline: false, strike: false },
    imageUrl: null, imagePublicId: null, createdAt: Date.now(), updatedAt: Date.now(), ...o,
  }),
  feedback: (o = {}) => ({ message: 'hi', createdAt: Date.now(), ...o }),
  device: (o = {}) => ({
    token: 'fcm-token', platform: 'android', timeZone: 'Asia/Kolkata', enabled: true, hour: 8, minute: 30,
    nextSendAt: Date.now() + 3600000, lastSentDay: null, updatedAt: Date.now(), ...o,
  }),
  project: (o = {}) => ({
    name: 'Site', description: 'About', status: 'active', startAt: 1000, dueAt: 2000, color: 'primary', createdAt: Date.now(),
    completedAt: null, state: 'live', deletedAt: null, deleteTasks: null, historyId: 'seed', ...o,
  }),
  update: (pid, o = {}) => ({ projectId: pid, worked: 'Did it', tasks: [], blockers: '', next: '', createdAt: Date.now(), historyId: 'seed', ...o }),
  entry: (pid, o = {}) => ({
    projectId: pid, itemType: 'task', itemId: 'x', kind: 'added', title: '', fields: [], from: null, to: null, at: F.Timestamp.now(), ...o,
  }),
};
const STATES = {
  live: {},
  archived: { state: 'archived', deletedAt: F.Timestamp.fromMillis(5000) },
  deleting: { state: 'deleting', deletedAt: F.Timestamp.fromMillis(5000), deleteTasks: true },
  erased: { state: 'erased', deletedAt: F.Timestamp.fromMillis(5000), deleteTasks: true, name: '', description: '', startAt: null, dueAt: null },
};
const COLS = ['tasks', 'events', 'goals', 'notes', 'feedback', 'devices', 'projects', 'projectUpdates', 'projectHistory'];

/** The approved save helper from the plan. `tweak` lets a test damage the entry. */
async function record(db, uid, e, change, tweak = (x) => x) {
  const col = F.collection(db, 'users', uid, 'projectHistory');
  const ref = e.id ? F.doc(col, e.id) : F.doc(col);
  const batch = F.writeBatch(db);
  change(batch, ref.id);
  const { id, ...rest } = e;
  const entry = tweak({ title: '', fields: [], from: null, to: null, ...rest, at: F.serverTimestamp() });
  if (entry) batch.set(ref, entry);
  return batch.commit();
}

module.exports = { F, makeEnv, test, summary, yes, no, eq, newId, D, STATES, COLS, record };
