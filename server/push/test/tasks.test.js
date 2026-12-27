// The task sweep (server/push/src/tasks.ts) against the local Firestore emulator, with a stand-in for FCM.
// Never talks to production: the emulator host and a demo project are forced below.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8181';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { taskSweep, dayEnd, overdueAt, KEEP_MS } from '../lib/src/tasks.js';

const app = initializeApp({ projectId: 'demo-tasks' }, 'tasks');
const db = getFirestore(app);
let seq = 0;
const id = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const MIN = 60000, HOUR = 60 * MIN;
// Firestore stamps the real time on every change, so these tests run on the real clock, a few minutes ahead.
let NOW;
const PREFS = { reminders: true, upcoming: false, upcomingMins: 30, overdue: true };

test.beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-tasks/databases/(default)/documents`, { method: 'DELETE' });
  NOW = Math.floor(Date.now() / MIN) * MIN + 5 * MIN;
});
test.after(async () => { await app.delete(); });

/** `synced`: when this phone's alarms last matched the tasks; by default before any of them existed. */
async function phone(uid, { synced = Date.now() - 24 * HOUR, ...o } = {}) {
  const ref = db.doc(`users/${uid}/devices/${id('d')}`);
  await ref.set({
    token: id('tok'), platform: 'android', timeZone: 'Asia/Kolkata', enabled: false, hour: 8, minute: 0, nextSendAt: null, lastSent: null,
    alerts: 'on', notify: PREFS, ...(synced === null ? {} : { syncedAt: Timestamp.fromMillis(synced) }), updatedAt: NOW, ...o,
  });
  return {
    ref, token: (await ref.get()).data().token, state: async () => (await ref.get()).data()?.alerts,
    sync: () => ref.update({ syncedAt: Timestamp.now() }),
  };
}
async function task(uid, o = {}) {
  const ref = db.doc(`users/${uid}/tasks/${id('t')}`);
  await ref.set({
    title: 'Call the bank', description: '', priority: 'medium', category: 'work', dueAt: NOW - MIN, hasTime: true,
    completed: false, completedAt: null, createdAt: Date.now(), ...o,
  });
  return ref;
}
function fakeFcm(fail = {}) {
  const sent = [];
  return {
    sent, to: (token) => sent.filter((m) => m.token === token), titles: () => sent.map((m) => m.notification.title.split(':')[0]),
    send: async (m) => {
      const f = fail[m.token];
      const code = Array.isArray(f) ? f.shift() : f;
      if (code) throw Object.assign(new Error('fcm'), { code });
      sent.push(m);
      return 'id';
    },
  };
}
const every5 = async (fcm, from, to) => { for (let t = from; t <= to; t += 5 * MIN) await taskSweep(db, fcm, t); };

test('a phone that has set its alarms gets nothing from the server', async () => {
  const u = id('u'); const p = await phone(u, { notify: { ...PREFS, upcoming: true } });
  await task(u, { dueAt: NOW + 40 * MIN, remindAt: NOW + 5 * MIN });
  await p.sync(); const fcm = fakeFcm();
  await every5(fcm, NOW, NOW + 2 * HOUR);
  assert.equal(fcm.sent.length, 0);
});

test('a second phone that has not seen the task gets each type once', async () => {
  const u = id('u'); const p = await phone(u, { notify: { ...PREFS, upcoming: true } });
  const t = await task(u, { dueAt: NOW + 60 * MIN, remindAt: NOW + 7 * MIN }); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW + 5 * MIN);
  assert.equal(fcm.sent.length, 0, 'not early');
  await every5(fcm, NOW + 10 * MIN, NOW + 2 * HOUR);
  assert.deepEqual(fcm.titles(), ['Reminder', 'Coming up', 'Overdue']);
  const [m] = fcm.to(p.token);
  assert.deepEqual(m.data, { kind: 'wedo-task', taskId: t.id, project: '' });
  assert.equal(m.android.priority, 'high');
  assert.equal(m.android.notification.channelId, 'task-reminders');
  assert.equal(m.android.notification.tag, `wedo-task-remind-${t.id}`, "the phone alarm's own id");
  assert.equal(fcm.sent[2].android.notification.channelId, 'overdue-tasks');
});

test('one phone up to date, the other not: only the other gets it', async () => {
  const u = id('u'); const a = await phone(u); const b = await phone(u); await task(u); await a.sync(); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW);
  assert.deepEqual([fcm.to(a.token).length, fcm.to(b.token).length], [0, 1]);
});

test('a task changed after its alarm went off is not announced again', async () => {
  const u = id('u'); const p = await phone(u);
  const t = await task(u, { dueAt: Date.now() - 2000 }); await p.sync();
  await new Promise((ok) => setTimeout(ok, 20));
  await t.update({ title: 'Renamed later' }); const fcm = fakeFcm();
  await every5(fcm, NOW, NOW + 30 * MIN);
  assert.equal(fcm.sent.length, 0);
});

test('a change in the last minute waits for the phone', async () => {
  const u = id('u'); const p = await phone(u); const now = Date.now() + 1000;
  await task(u, { dueAt: now - 500 }); const fcm = fakeFcm();
  await taskSweep(db, fcm, now); assert.equal(fcm.sent.length, 0, 'wait');
  await p.sync(); await taskSweep(db, fcm, now + 5 * MIN); assert.equal(fcm.sent.length, 0, 'the phone had it');
});

test('overlapping runs send it once', async () => {
  const u = id('u'); await phone(u); await task(u); const fcm = fakeFcm();
  await Promise.all([taskSweep(db, fcm, NOW), taskSweep(db, fcm, NOW), taskSweep(db, fcm, NOW + 1)]);
  assert.equal(fcm.sent.length, 1);
});

test('the switches are followed, each on its own', async () => {
  for (const [off, left] of [['reminders', ['Coming up', 'Overdue']], ['upcoming', ['Reminder', 'Overdue']], ['overdue', ['Reminder', 'Coming up']]]) {
    const u = id('u'); const p = await phone(u, { notify: { ...PREFS, upcoming: true, [off]: false } });
    await task(u, { dueAt: NOW + 45 * MIN, remindAt: NOW + 5 * MIN }); const fcm = fakeFcm();
    await every5(fcm, NOW, NOW + HOUR);
    assert.deepEqual(fcm.to(p.token).map((m) => m.notification.title.split(':')[0]), left, off);
    await db.recursiveDelete(db.doc(`users/${u}`)); await db.recursiveDelete(db.collection('system'));
  }
});

test('completed, deleted, blocked or older registrations: nothing is sent', async () => {
  const u = id('u'); await phone(u); const off = id('u'); await phone(off, { alerts: 'off' });
  const older = id('u'); const old = await phone(older); await old.ref.update({ alerts: null, notify: null });
  await task(u, { completed: true, completedAt: NOW, remindAt: NOW - MIN });
  await (await task(u)).delete();
  await task(off); await task(older); await task(id('nophone')); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW);
  assert.equal(fcm.sent.length, 0);
});

test('moving the reminder or the due time allows a new message; other edits do not', async () => {
  const u = id('u'); await phone(u); const t = await task(u, { dueAt: NOW + 20 * HOUR, remindAt: NOW - MIN }); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW);
  await t.update({ title: 'Again' }); await taskSweep(db, fcm, NOW + 5 * MIN);
  assert.equal(fcm.sent.length, 1, 'renamed only');
  await t.update({ remindAt: NOW + 12 * MIN }); await taskSweep(db, fcm, NOW + 10 * MIN);
  assert.equal(fcm.sent.length, 1, 'moved, not due');
  await taskSweep(db, fcm, NOW + 15 * MIN); await taskSweep(db, fcm, NOW + 20 * MIN);
  assert.equal(fcm.sent.length, 2);
});

test('a task without a time is announced at 9 AM the next day on the phone', async () => {
  const zone = 'Asia/Kolkata'; const nine = overdueAt({ dueAt: dayEnd(zone, NOW), hasTime: false }, zone);
  const u = id('u'); await phone(u); await task(u, { hasTime: false, dueAt: dayEnd(zone, NOW) }); const fcm = fakeFcm();
  for (let t = NOW; t < nine; t += 30 * MIN) await taskSweep(db, fcm, t);
  await taskSweep(db, fcm, nine - MIN); assert.equal(fcm.sent.length, 0, 'before 9');
  await taskSweep(db, fcm, nine + 4 * MIN); await taskSweep(db, fcm, nine + 9 * MIN);
  assert.equal(fcm.sent.length, 1);
});

test('9 AM is right across clock changes', () => {
  const s = (x) => Date.parse(x); const zone = 'America/New_York';
  assert.equal(overdueAt({ dueAt: s('2026-03-07T05:00:00Z'), hasTime: false }, zone), s('2026-03-08T13:00:00Z'));
  assert.equal(overdueAt({ dueAt: s('2026-10-31T04:00:00Z'), hasTime: false }, zone), s('2026-11-01T14:00:00Z'));
});

test('a reminder and overdue in the same minute are one message', async () => {
  const u = id('u'); await phone(u); await task(u, { dueAt: NOW - MIN, remindAt: NOW - MIN }); const fcm = fakeFcm();
  await every5(fcm, NOW, NOW + 20 * MIN);
  assert.deepEqual(fcm.titles(), ['Reminder']);
});

test('a new phone gets one summary of what is already overdue, then only new ones', async () => {
  const u = id('u'); const p = await phone(u, { alerts: 'new', synced: null }); const fcm = fakeFcm();
  for (const days of [0.001, 1, 10, 200]) await task(u, { dueAt: NOW - days * 24 * HOUR });
  await task(u, { dueAt: NOW + 7 * MIN, title: 'Later' });
  await Promise.all([taskSweep(db, fcm, NOW), taskSweep(db, fcm, NOW)]);
  await taskSweep(db, fcm, NOW + 5 * MIN);
  assert.equal(fcm.sent.filter((m) => /^You have/.test(m.notification.title)).length, 1);
  assert.equal(fcm.sent[0].notification.title, 'You have 4 overdue tasks');
  assert.equal(fcm.sent.length, 1);
  assert.equal(await p.state(), 'on');
  await taskSweep(db, fcm, NOW + 10 * MIN);
  assert.equal(fcm.sent[1].notification.title, 'Overdue: Later');
});

test('a new phone with nothing overdue, or with overdue alerts off, gets no summary', async () => {
  const u = id('u'); const p = await phone(u, { alerts: 'new' });
  const v = id('u'); const q = await phone(v, { alerts: 'new', notify: { ...PREFS, overdue: false } }); await task(v); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW);
  assert.equal(fcm.sent.length, 0);
  assert.deepEqual([await p.state(), await q.state()], ['on', 'on']);
});

test('a temporary FCM error is retried for that phone only, then sent once', async () => {
  const u = id('u'); const a = await phone(u); const b = await phone(u); await task(u);
  const v = id('u'); const n = await phone(v, { alerts: 'new' }); await task(v);
  const fcm = fakeFcm({ [a.token]: ['messaging/server-unavailable'], [n.token]: ['messaging/internal-error'] });
  const r = await taskSweep(db, fcm, NOW);
  assert.equal(r.retrying, 2); assert.equal(await n.state(), 'new');
  await taskSweep(db, fcm, NOW + 5 * MIN); await taskSweep(db, fcm, NOW + 10 * MIN);
  assert.deepEqual([fcm.to(a.token).length, fcm.to(b.token).length, fcm.to(n.token).length], [1, 1, 1]);
});

test('a dead token is removed; a permanent error is not retried', async () => {
  const u = id('u'); const gone = await phone(u); await task(u); const v = id('u'); const bad = await phone(v); await task(v);
  let calls = 0; const base = fakeFcm({ [gone.token]: 'messaging/registration-token-not-registered', [bad.token]: 'messaging/invalid-argument' });
  const fcm = { send: (m) => { calls++; return base.send(m); } };
  const r = await taskSweep(db, fcm, NOW); await taskSweep(db, fcm, NOW + 5 * MIN);
  assert.deepEqual([r.removed, r.failed, calls], [1, 1, 2]);
  assert.equal((await gone.ref.get()).exists, false);
  assert.equal((await bad.ref.get()).exists, true);
});

test('project tasks are announced only while the project is live', async () => {
  const u = id('u'); await phone(u); const fcm = fakeFcm();
  await db.doc(`users/${u}/projects/live`).set({ state: 'live' });
  await db.doc(`users/${u}/projects/old`).set({ state: 'archived' });
  await task(u, { title: 'Live', projectId: 'live' }); await task(u, { title: 'Old', projectId: 'old' });
  await taskSweep(db, fcm, NOW);
  assert.deepEqual(fcm.sent.map((m) => [m.notification.title, m.data.project]), [['Overdue: Live', '1']]);
});

test('after an outage it catches up', async () => {
  const u = id('u'); await phone(u); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW); await task(u, { dueAt: NOW + 2 * HOUR });
  await taskSweep(db, fcm, NOW + 6 * HOUR);
  assert.equal(fcm.sent.length, 1);
});

test('many users and pages: one each; near the time limit the rest waits for the next run', async () => {
  const phones = [];
  for (let i = 0; i < 12; i++) { const u = id('u'); phones.push(await phone(u)); await task(u); }
  const fcm = fakeFcm(); let ticks = 0;
  const r = await taskSweep(db, fcm, NOW, { pageSize: 5, concurrency: 3, deadline: 2, clock: () => ticks++ });
  assert.ok(r.deferred > 0);
  await taskSweep(db, fcm, NOW + 5 * MIN, { pageSize: 5, concurrency: 3 });
  for (const p of phones) assert.equal(fcm.to(p.token).length, 1);
});

test('an unknown time zone is treated as UTC; old records are removed', async () => {
  const u = id('u'); const p = await phone(u, { timeZone: 'Mars/Olympus' }); await task(u); const fcm = fakeFcm();
  await taskSweep(db, fcm, NOW);
  assert.equal(fcm.to(p.token).length, 1);
  assert.equal((await db.collection('taskAlerts').get()).size, 1);
  await taskSweep(db, fcm, NOW + KEEP_MS + MIN);
  assert.equal((await db.collection('taskAlerts').get()).size, 0);
  assert.equal(fcm.sent.length, 1);
});

test('the daily reminder of older app versions is untouched by a task run', async () => {
  const u = id('u'); const p = await phone(u, { enabled: true, nextSendAt: NOW - MIN, alerts: 'new' });
  await taskSweep(db, fakeFcm(), NOW);
  const d = (await p.ref.get()).data();
  assert.deepEqual([d.enabled, d.nextSendAt, d.lastSent], [true, NOW - MIN, null]);
});
