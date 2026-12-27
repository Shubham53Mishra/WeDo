// One whole push run (src/run.ts) and the secret check (src/auth.ts, api/run.ts), against the local emulator.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8181';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { runPush } from '../lib/src/run.js';
import { isAllowed } from '../lib/src/auth.js';
import { GET } from '../lib/api/run.js';

const app = initializeApp({ projectId: 'demo-run' }, 'run');
const db = getFirestore(app);
const MIN = 60000;
const deadline = Infinity;
test.beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-run/databases/(default)/documents`, { method: 'DELETE' });
});
test.after(async () => { await app.delete(); });

const fcm = () => { const sent = []; return { sent, send: async (m) => { sent.push(m); return 'id'; } }; };
const now = Date.now() + 5 * MIN; // past the minute the server leaves to the phone
async function seed() {
  const at = new Date(now);
  await db.doc('users/u/devices/d').set({
    token: 'tok', platform: 'android', timeZone: 'UTC', enabled: true, hour: at.getUTCHours(), minute: at.getUTCMinutes(),
    nextSendAt: now - 1, lastSent: null, alerts: 'on',
    notify: { reminders: true, upcoming: false, upcomingMins: 30, overdue: true }, updatedAt: now,
  });
  await db.doc('users/u/tasks/t').set({ title: 'T', dueAt: now - MIN, hasTime: true, completed: false });
}

test('one run sends the daily reminder and the task alert; both schedulers together still send each once', async () => {
  await seed(); const f = fcm();
  await Promise.all([runPush(db, f, now, { deadline }), runPush(db, f, now, { deadline })]);
  await runPush(db, f, now + 5 * MIN, { deadline });
  assert.deepEqual(f.sent.map((m) => m.data.kind).sort(), ['daily-planner', 'wedo-task']);
});

test('the backup does nothing after a recent run, and takes over when the main scheduler stops', async () => {
  const f = fcm();
  await runPush(db, f, now - 5 * MIN, { deadline });
  await seed();
  assert.equal((await runPush(db, f, now, { deadline, skipIfWithinMs: 8 * MIN })).skipped, true);
  assert.equal(f.sent.length, 0);
  assert.equal((await runPush(db, f, now + 10 * MIN, { deadline, skipIfWithinMs: 8 * MIN })).ok, true);
  assert.equal(f.sent.length, 2);
});

test('a failure in the daily part does not stop the task part, and is reported', async () => {
  await seed(); const f = fcm();
  const broken = new Proxy(db, { get: (t, k) => {
    if (k === 'collectionGroup') return (n) => {
      if (n === 'devices' && !broken.hit) { broken.hit = true; throw new Error('daily down'); }
      return t.collectionGroup(n);
    };
    const v = Reflect.get(t, k); return typeof v === 'function' ? v.bind(t) : v;
  } });
  const quiet = console.error; console.error = () => {};
  const r = await runPush(broken, f, now, { deadline }).finally(() => { console.error = quiet; });
  assert.equal(r.ok, false);
  assert.deepEqual(f.sent.map((m) => m.data.kind), ['wedo-task']);
});

test('only the right secret is let in, and a missing or short one lets nobody in', async () => {
  const secret = 's'.repeat(40);
  assert.equal(isAllowed(`Bearer ${secret}`, secret), true);
  for (const h of [null, '', secret, 'Bearer ', `Bearer ${secret}x`]) assert.equal(isAllowed(h, secret), false);
  assert.equal(isAllowed('Bearer ', ''), false);
  assert.equal(isAllowed('Bearer undefined', undefined), false);
  assert.equal(isAllowed('Bearer short', 'short'), false);
  delete process.env.PUSH_SECRET;
  assert.equal((await GET(new Request('https://x/api/run', { headers: { authorization: 'Bearer undefined' } }))).status, 401);
  process.env.PUSH_SECRET = secret;
  assert.equal((await GET(new Request('https://x/api/run'))).status, 401);
});
