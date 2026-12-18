// The reminder sweep (functions/src/sweep.ts) against the local Firestore emulator, with a stand-in for FCM.
// Never talks to production: the emulator host and a demo project are forced below.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8181';
const test = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { sweep, reminderMessage, STALE_MS } = require('../lib/sweep');

const app = initializeApp({ projectId: 'demo-functions' }, `sweep-${Date.now()}`);
const db = getFirestore(app);
let seq = 0;
const id = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const NOW = Date.parse('2026-12-18T03:00:00Z'); // 8:30 in India
const TOMORROW = Date.parse('2026-12-19T03:00:00Z');
const MIN = 60000;

const device = (o = {}) => ({
  token: id('tok'), platform: 'android', timeZone: 'Asia/Kolkata', enabled: true, hour: 8, minute: 30,
  nextSendAt: NOW, lastSent: null, updatedAt: NOW, ...o,
});
async function put(o) {
  const ref = db.doc(`users/${id('u')}/devices/${id('d')}`);
  await ref.set(device(o));
  return ref;
}
/** A stand-in for FCM; `fail` maps a token to an error code (or a list of codes, one per attempt). */
function fakeFcm(fail = {}) {
  const sent = [];
  return {
    sent,
    count: (token) => sent.filter((m) => m.token === token).length,
    send: async (m) => {
      const f = fail[m.token];
      const code = Array.isArray(f) ? f.shift() : f;
      if (code) throw Object.assign(new Error('fcm'), { code });
      sent.push(m);
      return 'id';
    },
  };
}
const data = async (ref) => (await ref.get()).data();

test.after(async () => { await app.delete(); });

test('a due reminder is sent once, as a normal notification, and moved to tomorrow', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  const mine = fcm.sent.filter((m) => m.token === token);
  assert.equal(mine.length, 1);
  assert.deepEqual(mine[0], reminderMessage(token));
  assert.equal(mine[0].android.notification.channelId, 'daily-reminders');
  assert.equal(mine[0].android.notification.sound, 'default');
  assert.equal(mine[0].android.priority, 'normal');
  assert.deepEqual(mine[0].data, { kind: 'daily-planner', url: '/planner' });
  const d = await data(ref);
  assert.equal(d.nextSendAt, TOMORROW);
  assert.equal(d.lastSent, '2026-12-18T08:30');
});

test('running again (retry or overlapping runs) sends nothing more', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await Promise.all([sweep(db, fcm, NOW), sweep(db, fcm, NOW)]);
  await sweep(db, fcm, NOW + MIN);
  assert.equal(fcm.count(token), 1);
});

test('the app saving the same time again the same day still gives one reminder', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  await ref.update({ nextSendAt: NOW }); // same slot written back
  await sweep(db, fcm, NOW + 1000);
  assert.equal(fcm.count(token), 1);
  assert.equal((await data(ref)).nextSendAt, TOMORROW);
});

test('a new time later the same day is sent the same day, once', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW); // 8:30 sent
  const nine = Date.parse('2026-12-18T15:30:00Z'); // 21:00 in India
  await ref.update({ hour: 21, minute: 0, nextSendAt: nine });
  await sweep(db, fcm, nine);
  await sweep(db, fcm, nine + 5 * MIN);
  assert.equal(fcm.count(token), 2);
  assert.equal((await data(ref)).lastSent, '2026-12-18T21:00');
});

test('turned off and on again before the reminder time: it is still sent that day', async () => {
  const ref = await put({ enabled: false, nextSendAt: null });
  await ref.update({ enabled: true, nextSendAt: NOW });
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  assert.equal(fcm.count(token), 1);
});

test('the next day it is sent again', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  await sweep(db, fcm, TOMORROW);
  assert.equal(fcm.count(token), 2);
});

test('not yet due, or turned off: nothing is sent', async () => {
  const later = await put({ nextSendAt: NOW + MIN });
  const off = await put({ enabled: false, nextSendAt: null });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  assert.equal(fcm.count((await data(later)).token) + fcm.count((await data(off)).token), 0);
});

test('one token in several registrations gets one message per run', async () => {
  const token = id('shared');
  await put({ token });
  await put({ token });
  await put({ token });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  assert.equal(fcm.count(token), 1);
});

test('a token FCM says is gone is removed', async () => {
  const gone = await put();
  const fcm = fakeFcm({ [(await data(gone)).token]: 'messaging/registration-token-not-registered' });
  const r = await sweep(db, fcm, NOW);
  assert.equal((await gone.get()).exists, false);
  assert.ok(r.removed >= 1);
});

test('a temporary FCM error is retried by the next run, and then sent once', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm({ [token]: ['messaging/server-unavailable'] });
  const first = await sweep(db, fcm, NOW);
  assert.ok(first.retrying >= 1);
  const d = await data(ref);
  assert.equal(d.nextSendAt, NOW, 'still due');
  assert.equal(d.lastSent, null, 'claim undone');
  await sweep(db, fcm, NOW + 5 * MIN);
  await sweep(db, fcm, NOW + 10 * MIN);
  assert.equal(fcm.count(token), 1);
});

test('a permanent error is not retried every run', async () => {
  const ref = await put();
  const { token } = await data(ref);
  const fcm = fakeFcm({ [token]: 'messaging/invalid-argument' });
  const r = await sweep(db, fcm, NOW);
  assert.ok(r.failed >= 1);
  assert.equal((await data(ref)).nextSendAt, TOMORROW);
  assert.equal((await ref.get()).exists, true, 'kept');
});

test('a reminder hours late (after an outage) is skipped, not sent at an odd hour', async () => {
  const ref = await put({ nextSendAt: NOW - STALE_MS - MIN });
  const { token } = await data(ref);
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  assert.equal(fcm.count(token), 0);
  assert.ok((await data(ref)).nextSendAt > NOW);
});

test('an unknown time zone turns the reminder off instead of failing every run', async () => {
  const ref = await put({ timeZone: 'Mars/Olympus' });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  const d = await data(ref);
  assert.equal(d.enabled, false);
  assert.equal(d.nextSendAt, null);
  assert.equal(fcm.count(d.token), 0);
});

test('many due reminders are read page by page, each sent once', async () => {
  const at = NOW - 30 * MIN; // a slot of its own, so other tests' devices don't interfere
  const refs = await Promise.all(Array.from({ length: 25 }, () => put({ nextSendAt: at, hour: 8, minute: 0 })));
  const tokens = await Promise.all(refs.map(async (r) => (await data(r)).token));
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW, { pageSize: 4, concurrency: 3 });
  for (const t of tokens) assert.equal(fcm.count(t), 1);
});

test('near the time limit, the rest is left due for the next run', async () => {
  const refs = await Promise.all(Array.from({ length: 6 }, () => put({ nextSendAt: NOW - 40 * MIN, hour: 7, minute: 50 })));
  let ticks = 0;
  const fcm = fakeFcm();
  const r = await sweep(db, fcm, NOW, { pageSize: 50, concurrency: 2, deadline: 2, clock: () => ticks++ });
  assert.ok(r.deferred > 0, 'some deferred');
  const left = (await Promise.all(refs.map(data))).filter((d) => d.nextSendAt <= NOW).length;
  assert.ok(left > 0, 'still due');
  await sweep(db, fcm, NOW);
  for (const ref of refs) assert.equal(fcm.count((await data(ref)).token), 1);
});
