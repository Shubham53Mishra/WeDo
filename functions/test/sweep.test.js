// The reminder sweep (functions/src/sweep.ts) against the local Firestore emulator, with a stand-in for FCM.
// Never talks to production: the emulator host and a demo project are forced below.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8181';
const test = require('node:test');
const assert = require('node:assert/strict');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { sweep, reminderMessage } = require('../lib/sweep');

const app = initializeApp({ projectId: 'demo-functions' }, `sweep-${Date.now()}`);
const db = getFirestore(app);
let seq = 0;
const id = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const NOW = Date.parse('2026-12-18T03:00:00Z'); // 8:30 in India

const device = (o = {}) => ({
  token: id('tok'), platform: 'android', timeZone: 'Asia/Kolkata', enabled: true, hour: 8, minute: 30,
  nextSendAt: NOW, lastSentDay: null, updatedAt: NOW, ...o,
});
async function put(o) {
  const ref = db.doc(`users/${id('u')}/devices/${id('d')}`);
  await ref.set(device(o));
  return ref;
}
function fakeFcm(fail = {}) {
  const sent = [];
  return { sent, send: async (m) => { if (fail[m.token]) throw Object.assign(new Error('fcm'), { code: fail[m.token] }); sent.push(m); return 'id'; } };
}
const data = async (ref) => (await ref.get()).data();

test.after(async () => { await app.delete(); });

test('a due reminder is sent once, as a normal notification, and moved to tomorrow', async () => {
  const ref = await put();
  const token = (await data(ref)).token;
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  const mine = fcm.sent.filter((m) => m.token === token);
  assert.equal(mine.length, 1);
  assert.deepEqual(mine[0], reminderMessage(mine[0].token));
  assert.equal(mine[0].android.notification.channelId, 'daily-reminders');
  assert.equal(mine[0].android.notification.sound, 'default');
  assert.equal(mine[0].android.priority, 'normal');
  assert.deepEqual(mine[0].data, { kind: 'daily-planner', url: '/planner' });
  const d = await data(ref);
  assert.equal(d.nextSendAt, Date.parse('2026-12-19T03:00:00Z'));
  assert.equal(d.lastSentDay, '2026-12-18');
});

test('running again (retry or overlap) sends nothing more', async () => {
  const ref = await put();
  const token = (await data(ref)).token;
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  await sweep(db, fcm, NOW);
  await sweep(db, fcm, NOW + 60000);
  assert.equal(fcm.sent.filter((m) => m.token === token).length, 1);
});

test('a client resetting nextSendAt the same day still gets only one reminder', async () => {
  const ref = await put();
  const token = (await data(ref)).token;
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  await ref.update({ nextSendAt: NOW });
  await sweep(db, fcm, NOW + 1000);
  assert.equal(fcm.sent.filter((m) => m.token === token).length, 1);
  assert.equal((await data(ref)).nextSendAt, Date.parse('2026-12-19T03:00:00Z'));
});

test('the next day it is sent again', async () => {
  const ref = await put();
  const token = (await data(ref)).token;
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  await sweep(db, fcm, Date.parse('2026-12-19T03:00:00Z'));
  assert.equal(fcm.sent.filter((m) => m.token === token).length, 2);
});

test('not yet due, or turned off: nothing is sent', async () => {
  const later = await put({ nextSendAt: NOW + 60000 });
  const off = await put({ enabled: false, nextSendAt: null });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  const tokens = [(await data(later)).token, (await data(off)).token];
  assert.equal(fcm.sent.filter((m) => tokens.includes(m.token)).length, 0);
});

test('one token in several registrations gets one message per run', async () => {
  const token = id('shared');
  await put({ token });
  await put({ token });
  await put({ token });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  assert.equal(fcm.sent.filter((m) => m.token === token).length, 1);
});

test('a token FCM says is gone is removed; other errors keep the device', async () => {
  const gone = await put();
  const flaky = await put();
  const fcm = fakeFcm({
    [(await data(gone)).token]: 'messaging/registration-token-not-registered',
    [(await data(flaky)).token]: 'messaging/internal-error',
  });
  await sweep(db, fcm, NOW);
  assert.equal((await gone.get()).exists, false);
  assert.equal((await flaky.get()).exists, true);
});

test('an unknown time zone turns the reminder off instead of failing every run', async () => {
  const ref = await put({ timeZone: 'Mars/Olympus' });
  const fcm = fakeFcm();
  await sweep(db, fcm, NOW);
  const d = await data(ref);
  assert.equal(d.enabled, false);
  assert.equal(d.nextSendAt, null);
  assert.equal(fcm.sent.filter((m) => m.token === d.token).length, 0);
});
