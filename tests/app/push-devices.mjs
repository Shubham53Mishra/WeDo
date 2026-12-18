// FCM registration for the daily reminder: the decision (src/utils/devices.ts) and the app's own
// Firestore code (src/services/devices.ts, driven by src/utils/reminder.ts) against the real rules.
// Run: node --import ./tests/app/register.mjs tests/app/push-devices.mjs   (inside tests/with-emulator.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { disableNetwork, doc, enableNetwork, getDoc, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';
import { useDb } from './stubs/firebase.mjs';
import { removeDevice, syncDevice, updateDeviceToken } from '@/services/devices';
import { nextLocal, planDevice } from '@/utils/devices';
import { changeReminderTime, disableReminder, enableReminder, REMINDER_KIND, syncReminder } from '@/utils/reminder';

setLogLevel('silent');
const here = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(here, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-push', firestore: { host: '127.0.0.1', port: 8181, rules } });

let passed = 0, failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n     ')}`);
  }
}
const eq = (a, b, label) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${label}: got ${x}, expected ${y}`);
};
let seq = 0;
const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const admin = async (fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
const stored = (uid, id) => admin(async (db) => (await getDoc(doc(db, 'users', uid, 'devices', id))).data() ?? null);
const ZONE = 'Asia/Kolkata';

/** A signed-in user whose Firestore connection the app code uses, and this phone's install id. */
async function phone(o = {}) {
  const uid = newId('u');
  await admin((db) => setDoc(doc(db, 'users', uid), {
    name: 'Test', email: null, photoURL: null, photoPublicId: null, theme: 'light', createdAt: Date.now(),
  }));
  const db = env.authenticatedContext(uid).firestore();
  useDb(db);
  const install = newId('a');
  const state = { token: o.token ?? newId('tok'), tokenCalls: 0, tokenFails: false };
  const deviceEnv = () => ({
    token: async () => {
      state.tokenCalls++;
      if (state.tokenFails) throw new Error('FCM unavailable');
      return state.token;
    },
    timeZone: o.timeZone ?? ZONE,
    now: Date.now(),
  });
  return { uid, db, install, state, deviceEnv, get: () => stored(uid, install) };
}

/**
 * The installed app's reminder: the same rules as src/services/reminder.ts's push transport, with the
 * phone's notification permission and local schedule faked and the Firestore part real.
 */
function pushReminder(p, permission = 'granted') {
  const local = [{ identifier: 'old-local', kind: REMINDER_KIND }]; // a leftover from Expo Go
  let saved = null;
  const api = {
    permission: async () => permission,
    request: async () => permission === 'granted',
    scheduled: async () => [...local],
    cancel: async (id) => { local.splice(local.findIndex((n) => n.identifier === id), 1); },
    scheduleDaily: async () => { throw new Error('push must not schedule locally'); },
    remote: (s) => syncDevice(p.uid, p.install, s, p.deviceEnv()).then(() => undefined),
  };
  const store = { get: async () => saved, set: async (v) => { saved = v; } };
  return { api, store, local };
}

/** Counts Firestore writes by watching the document's update time. */
async function writesDuring(p, fn) {
  const before = await p.get();
  await fn();
  const after = await p.get();
  return JSON.stringify(before) === JSON.stringify(after) ? 0 : 1;
}

// ---- the decision, without Firestore ------------------------------------------------------------

await test('decision: first time on creates a registration with the token, zone and next time', async () => {
  const now = Date.now();
  const plan = await planDevice(null, { enabled: true, hour: 8, minute: 30 }, { token: async () => 'T', timeZone: ZONE, now });
  eq(plan.kind, 'create', 'kind');
  eq([plan.data.token, plan.data.timeZone, plan.data.enabled, plan.data.lastSent, plan.data.platform], ['T', ZONE, true, null, 'android'], 'fields');
  eq(plan.data.nextSendAt, nextLocal(8, 30, now), 'next time');
});

await test('decision: off never asks for the token, and writes only when it was on', async () => {
  let asked = 0;
  const env2 = { token: async () => { asked++; return 'T'; }, timeZone: ZONE, now: Date.now() };
  eq((await planDevice(null, { enabled: false, hour: 8, minute: 0 }, env2)).kind, 'none', 'never registered');
  const off = { token: 'T', platform: 'android', timeZone: ZONE, enabled: false, hour: 8, minute: 0, nextSendAt: null, lastSent: null, updatedAt: 1 };
  eq((await planDevice(off, { enabled: false, hour: 8, minute: 0 }, env2)).kind, 'none', 'already off');
  const on = { ...off, enabled: true, nextSendAt: 5 };
  const plan = await planDevice(on, { enabled: false, hour: 8, minute: 0 }, env2);
  eq([plan.kind, plan.data.enabled, plan.data.nextSendAt, 'token' in plan.data], ['update', false, null, false], 'turned off');
  eq(asked, 0, 'token never asked for');
});

await test('decision: unchanged settings write nothing and keep a due time; a new token changes only the token', async () => {
  const on = { token: 'T', platform: 'android', timeZone: ZONE, enabled: true, hour: 8, minute: 0, nextSendAt: 5, lastSent: null, updatedAt: 1 };
  const same = { token: async () => 'T', timeZone: ZONE, now: Date.now() };
  eq((await planDevice(on, { enabled: true, hour: 8, minute: 0 }, same)).kind, 'none', 'unchanged');
  const plan = await planDevice(on, { enabled: true, hour: 8, minute: 0 }, { ...same, token: async () => 'T2' });
  eq([plan.kind, Object.keys(plan.data).sort()], ['update', ['token', 'updatedAt']], 'token only');
  const moved = await planDevice(on, { enabled: true, hour: 8, minute: 0 }, { ...same, timeZone: 'Europe/London' });
  eq([moved.kind, moved.data.timeZone, moved.data.nextSendAt === 5], ['update', 'Europe/London', false], 'new time zone reschedules');
});

await test('decision: the next local time is today when still ahead, otherwise tomorrow', async () => {
  const at = new Date(2026, 11, 18, 10, 0, 0).getTime();
  eq(nextLocal(10, 30, at), new Date(2026, 11, 18, 10, 30).getTime(), 'later today');
  eq(nextLocal(10, 0, at), new Date(2026, 11, 19, 10, 0).getTime(), 'exactly now: tomorrow');
  eq(nextLocal(9, 0, at), new Date(2026, 11, 19, 9, 0).getTime(), 'earlier: tomorrow');
});

// ---- the app's Firestore code under the real rules ----------------------------------------------

await test('turning the reminder on registers the token, zone and time; local leftovers are cancelled', async () => {
  const p = await phone();
  const r = pushReminder(p);
  const res = await enableReminder(r.api, r.store, 7, 45);
  eq(res.status, 'on', 'status');
  const d = await p.get();
  eq([d.token, d.timeZone, d.enabled, d.hour, d.minute, d.lastSent], [p.state.token, ZONE, true, 7, 45, null], 'registration');
  eq(d.nextSendAt, nextLocal(7, 45, d.updatedAt), 'next time');
  eq(r.local.length, 0, 'no local reminder left');
});

await test('turning it off stops the server reminder, keeps the registration, and works without FCM', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  p.state.tokenFails = true; // FCM unavailable
  const res = await disableReminder(r.api, r.store);
  eq(res.status, 'off', 'status');
  const d = await p.get();
  eq([d.enabled, d.nextSendAt, d.token], [false, null, p.state.token], 'off, same token');
});

await test('changing the time reschedules; turning it back on reschedules from now', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  await changeReminderTime(r.api, r.store, 21, 15);
  let d = await p.get();
  eq([d.hour, d.minute, d.nextSendAt], [21, 15, nextLocal(21, 15, d.updatedAt)], 'new time');
  await disableReminder(r.api, r.store);
  await enableReminder(r.api, r.store, 21, 15);
  d = await p.get();
  eq([d.enabled, d.nextSendAt], [true, nextLocal(21, 15, d.updatedAt)], 'on again');
});

await test('the server marker survives every app change, so a slot is never sent twice', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  await admin((db) => updateDoc(doc(db, 'users', p.uid, 'devices', p.install), { lastSent: '2026-12-18T08:00' }));
  await changeReminderTime(r.api, r.store, 9, 0);
  await disableReminder(r.api, r.store);
  await enableReminder(r.api, r.store, 9, 30);
  eq((await p.get()).lastSent, '2026-12-18T08:00', 'kept');
});

await test('app start with nothing changed: no write, and a due time is not pushed to tomorrow', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  const due = Date.now() - 60000; // due a minute ago, the server hasn't run yet
  await admin((db) => updateDoc(doc(db, 'users', p.uid, 'devices', p.install), { nextSendAt: due }));
  const writes = await writesDuring(p, () => syncReminder(r.api, r.store));
  eq(writes, 0, 'no write');
  eq((await p.get()).nextSendAt, due, 'still due');
});

await test('app start with the reminder off and never registered: nothing is created', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await syncReminder(r.api, r.store);
  eq(await p.get(), null, 'no document');
  eq(p.state.tokenCalls, 0, 'token never asked for');
});

await test('notifications blocked since: app start turns the server reminder off', async () => {
  const p = await phone();
  const on = pushReminder(p);
  await enableReminder(on.api, on.store, 8, 0);
  const blocked = pushReminder(p, 'denied');
  await blocked.store.set(await on.store.get());
  const res = await syncReminder(blocked.api, blocked.store);
  eq(res.status, 'denied', 'status');
  eq((await p.get()).enabled, false, 'off on the server');
});

await test('a new FCM token replaces the stored one and leaves the time alone', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  const before = await p.get();
  eq(await updateDeviceToken(p.uid, p.install, 'fresh-token', Date.now()), true, 'updated');
  eq(await updateDeviceToken(p.uid, p.install, 'fresh-token', Date.now()), false, 'same token: no write');
  const d = await p.get();
  eq([d.token, d.nextSendAt, d.hour], ['fresh-token', before.nextSendAt, 8], 'only the token');
  const none = await phone();
  eq(await updateDeviceToken(none.uid, none.install, 'x', Date.now()), false, 'nothing registered: nothing created');
});

await test('two phones of the same user each keep their own registration', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  const second = { ...p, install: newId('a'), get: () => stored(p.uid, second.install) };
  const r2 = pushReminder(second);
  await enableReminder(r2.api, r2.store, 20, 0);
  eq([(await p.get()).hour, (await second.get()).hour], [8, 20], 'both kept');
});

await test("another user can't register on or read someone else's device", async () => {
  const victim = await phone();
  const r = pushReminder(victim);
  await enableReminder(r.api, r.store, 8, 0);
  const attacker = await phone();
  let refused = 0;
  try { await syncDevice(victim.uid, victim.install, { enabled: true, hour: 3, minute: 0 }, attacker.deviceEnv()); } catch (e) { if (e.code === 'permission-denied') refused++; }
  try { await updateDeviceToken(victim.uid, victim.install, 'hijack', Date.now()); } catch (e) { if (e.code === 'permission-denied') refused++; }
  eq(refused, 2, 'both refused');
  eq((await victim.get()).token, victim.state.token, 'untouched');
});

await test('logout removes the registration', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  eq(await removeDevice(p.uid, p.install), 'removed', 'result');
  eq(await p.get(), null, 'gone');
});

await test('logout while offline returns quickly; the delete is sent once back online', async () => {
  const p = await phone();
  const r = pushReminder(p);
  await enableReminder(r.api, r.store, 8, 0);
  await disableNetwork(p.db);
  const t = Date.now();
  const res = await removeDevice(p.uid, p.install, 300);
  const took = Date.now() - t;
  eq(res, 'queued', 'result');
  if (took > 2000) throw new Error(`took ${took} ms`);
  await enableNetwork(p.db);
  for (let i = 0; i < 50 && (await p.get()); i++) await new Promise((ok) => setTimeout(ok, 100));
  eq(await p.get(), null, 'deleted after reconnecting');
});

console.log(`\n${passed} passed, ${failed} failed`);
await env.cleanup();
process.exit(failed ? 1 : 0);
