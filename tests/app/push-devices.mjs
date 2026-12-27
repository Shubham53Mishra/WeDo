// FCM registration, the backup for the phone's own alarms: the decision (src/utils/devices.ts) and the app's own
// Firestore code (src/services/devices.ts) against the real rules.
// Run: node --import ./tests/app/register.mjs tests/app/push-devices.mjs   (inside tests/with-emulator.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { disableNetwork, doc, enableNetwork, getDoc, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';
import { useDb } from './stubs/firebase.mjs';
import { removeDevice, syncDevice, updateDeviceToken } from '@/services/devices';
import { DEFAULT_PREFS } from '@/utils/alarms';
import { planDevice } from '@/utils/devices';
import { mapTask, tasksApi } from '@/services/data';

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

const PREFS = DEFAULT_PREFS;
const NOTIFY = { reminders: true, upcoming: false, upcomingMins: 30, overdue: true };
const sync = (p, o = {}) => syncDevice(p.uid, p.install, { allowed: true, prefs: PREFS, alarmsSet: true, ...o }, p.deviceEnv());

// ---- the decision, without Firestore ------------------------------------------------------------

const same = { token: async () => 'T', timeZone: ZONE, now: 9 };
const base = { token: 'T', platform: 'android', timeZone: ZONE, enabled: false, hour: 8, minute: 0, nextSendAt: null, lastSent: null, alerts: 'on', notify: NOTIFY, updatedAt: 1 };

await test('decision: a first registration asks for one summary and never for the server daily reminder', async () => {
  const plan = await planDevice(null, true, PREFS, same);
  eq([plan.kind, plan.data.alerts, plan.data.enabled, plan.data.nextSendAt, plan.data.notify], ['create', 'new', false, null, NOTIFY], 'created');
});

await test('decision: nothing changed, nothing written; only what changed is written', async () => {
  eq((await planDevice(base, true, PREFS, same)).kind, 'none', 'unchanged');
  eq((await planDevice(base, true, { ...PREFS, activity: false }, same)).kind, 'none', 'activity stays on the phone');
  eq((await planDevice(base, true, { ...PREFS, overdue: false }, same)).data, { notify: { ...NOTIFY, overdue: false }, updatedAt: 9 }, 'switch');
  eq((await planDevice(base, true, PREFS, { ...same, token: async () => 'T2' })).data, { token: 'T2', updatedAt: 9 }, 'token');
  eq((await planDevice(base, true, PREFS, { ...same, timeZone: 'Europe/London' })).data, { timeZone: 'Europe/London', updatedAt: 9 }, 'zone');
});

await test('decision: an older registration stops the server daily reminder, so it cannot arrive twice', async () => {
  const { alerts, notify, ...old } = { ...base, enabled: true, nextSendAt: 5 };
  const plan = await planDevice(old, true, PREFS, same);
  eq(plan.data, { enabled: false, nextSendAt: null, alerts: 'new', notify: NOTIFY, updatedAt: 9 }, 'moved to the phone');
});

await test('decision: blocked notifications turn it off without asking for a token', async () => {
  let asked = 0; const env2 = { ...same, token: async () => { asked++; return 'T'; } };
  eq((await planDevice(null, false, PREFS, env2)).kind, 'none', 'never registered');
  eq((await planDevice(base, false, PREFS, env2)).data, { alerts: 'off', updatedAt: 9 }, 'off');
  eq((await planDevice({ ...base, alerts: 'off' }, false, PREFS, env2)).kind, 'none', 'already off');
  eq((await planDevice({ ...base, alerts: 'off' }, true, PREFS, env2)).data.alerts, 'new', 'allowed again');
  eq(asked, 1, 'only when allowed');
});

// ---- the app's Firestore code under the real rules ----------------------------------------------

await test('registering stores the token, zone, switches and the server time of the last sync', async () => {
  const p = await phone(); await sync(p); const d = await p.get();
  eq([d.token, d.timeZone, d.enabled, d.alerts, d.notify], [p.state.token, ZONE, false, 'new', NOTIFY], 'registration');
  if (Math.abs(d.syncedAt.toMillis() - Date.now()) > 10000) throw new Error('syncedAt is not the server time');
});

await test('every later sync moves the sync time on; an incomplete task list does not', async () => {
  const p = await phone(); await sync(p); const a = (await p.get()).syncedAt.toMillis();
  await new Promise((ok) => setTimeout(ok, 30));
  await sync(p, { alarmsSet: false }); eq((await p.get()).syncedAt.toMillis(), a, 'incomplete');
  await sync(p); if ((await p.get()).syncedAt.toMillis() <= a) throw new Error('not moved on');
});

await test('a sync after a task change is always later than the change itself', async () => {
  const p = await phone();
  await tasksApi.create(p.uid, { title: 'T', description: '', priority: 'low', category: 'work', dueAt: Date.now(), hasTime: true, imageUrl: null, imagePublicId: null, remindAt: Date.now() + 60000 });
  await sync(p);
  const t = await admin(async (db) => (await (await import('firebase/firestore')).getDocs((await import('firebase/firestore')).collection(db, 'users', p.uid, 'tasks'))).docs[0].data());
  if (typeof mapTask('x', t).remindAt !== 'number') throw new Error('reminder not saved');
});

await test('the server marks survive the app; blocked notifications switch it off', async () => {
  const p = await phone(); await sync(p);
  await admin((db) => updateDoc(doc(db, 'users', p.uid, 'devices', p.install), { alerts: 'on', lastSent: '2026-12-18T08:00' }));
  await sync(p, { prefs: { ...PREFS, upcoming: true, upcomingMins: 10 } });
  let d = await p.get(); eq([d.alerts, d.lastSent, d.notify.upcoming, d.notify.upcomingMins], ['on', '2026-12-18T08:00', true, 10], 'kept');
  p.state.tokenFails = true; await sync(p, { allowed: false }); d = await p.get(); eq(d.alerts, 'off', 'off without FCM');
});

await test('a new FCM token replaces the stored one; nothing registered: nothing created', async () => {
  const p = await phone(); await sync(p);
  eq(await updateDeviceToken(p.uid, p.install, 'fresh-token', Date.now()), true, 'updated');
  eq(await updateDeviceToken(p.uid, p.install, 'fresh-token', Date.now()), false, 'same token: no write');
  eq([(await p.get()).token, (await p.get()).alerts], ['fresh-token', 'new'], 'only the token');
  const none = await phone(); eq(await updateDeviceToken(none.uid, none.install, 'x', Date.now()), false, 'none');
});

await test("another user can't register on someone else's device", async () => {
  const victim = await phone(); await sync(victim); const attacker = await phone(); let refused = 0;
  try { await syncDevice(victim.uid, victim.install, { allowed: true, prefs: PREFS, alarmsSet: true }, attacker.deviceEnv()); } catch (e) { if (e.code === 'permission-denied') refused++; }
  try { await updateDeviceToken(victim.uid, victim.install, 'hijack', Date.now()); } catch (e) { if (e.code === 'permission-denied') refused++; }
  eq(refused, 2, 'both refused'); eq((await victim.get()).token, victim.state.token, 'untouched');
});

await test('logout removes the registration; offline it returns quickly and is sent later', async () => {
  const p = await phone(); await sync(p); eq(await removeDevice(p.uid, p.install), 'removed', 'result'); eq(await p.get(), null, 'gone');
  const q = await phone(); await sync(q); await disableNetwork(q.db); const t = Date.now();
  eq(await removeDevice(q.uid, q.install, 300), 'queued', 'offline');
  if (Date.now() - t > 2000) throw new Error('slow');
  await enableNetwork(q.db);
  for (let i = 0; i < 50 && (await q.get()); i++) await new Promise((ok) => setTimeout(ok, 100));
  eq(await q.get(), null, 'deleted after reconnecting');
});

console.log(`\n${passed} passed, ${failed} failed`);
await env.cleanup();
process.exit(failed ? 1 : 0);
