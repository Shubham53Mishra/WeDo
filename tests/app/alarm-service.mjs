// The app's own alarm service (src/services/alarms.ts) with Android and the push registration replaced by
// stand-ins. Run: node --import ./tests/app/register.mjs tests/app/alarm-service.mjs
import { state } from './stubs/phone.mjs';
import { cancelTaskAlarms, getPrefs, notificationsAllowed, onPrefsChange, savePrefs, showActivity, syncAlarms } from '@/services/alarms';

let passed = 0, failed = 0;
async function test(name, fn) {
  await cancelTaskAlarms(); state.storage.clear(); state.scheduled.clear(); state.shown = []; state.told = []; state.asked = 0; state.granted = true; state.push = async () => {};
  try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const H = 3600000;
const task = (o = {}) => ({ id: 'a', title: 'A', dueAt: Date.now() + 2 * H, hasTime: true, completed: false, remindAt: Date.now() + H, ...o });
const ids = () => [...state.scheduled.keys()].sort();

await test('sets exact alarms, tells the server afterwards, and does nothing the second time', async () => {
  const t = task(); await syncAlarms({ tasks: [t], complete: true }); await wait(5);
  const r = state.scheduled.get('wedo-task-remind-a').trigger;
  eq([r.date, r.delivery, r.channelId], [t.remindAt, 'alarmClock', 'task-reminders'], 'saved time, never moved');
  eq(ids(), ['wedo-task-overdue-a', 'wedo-task-remind-a'], 'both');
  eq([state.told[0].alarmsSet, state.told[0].alarms], [true, 2], 'told once they were set');
  const before = state.scheduled.get('wedo-task-remind-a'); await syncAlarms({ tasks: [t], complete: true });
  eq(state.scheduled.get('wedo-task-remind-a') === before, true, 'left alone');
});

await test('a connection that hangs or fails never holds up the alarms', async () => {
  let release; state.push = () => new Promise((ok) => { release = ok; });
  await syncAlarms({ tasks: [task()], complete: true });
  await syncAlarms({ tasks: [task({ completed: true })], complete: true }); eq(ids(), [], 'cancelled while it hangs');
  await syncAlarms({ tasks: [task({ id: 'b' })], complete: true }); eq(ids().length, 2, 'set while it hangs');
  eq(state.told.length, 1, 'one at a time'); release(); await wait(5); eq(state.told.length, 2, 'then only the newest'); release(); await wait(5);
});

await test('changes arriving together end with the newest', async () => {
  const runs = [1, 2, 3, 4].map((i) => syncAlarms({ tasks: [task({ id: `t${i}` })], complete: true })); await Promise.all(runs);
  eq(ids(), ['wedo-task-overdue-t4', 'wedo-task-remind-t4'], 'only the last');
});

await test('signing out while alarms are being set leaves none', async () => {
  const run = syncAlarms({ tasks: Array.from({ length: 20 }, (_, i) => task({ id: `t${i}` })), complete: true });
  await cancelTaskAlarms(); await run; eq(ids(), [], 'none');
});

await test('switches are saved, announced and followed; activity can be off', async () => {
  let told = 0; const off = onPrefsChange(() => told++);
  await savePrefs({ ...(await getPrefs()), reminders: false, activity: false }); off(); eq(told, 1, 'announced');
  await syncAlarms({ tasks: [task()], complete: true }); eq(ids(), ['wedo-task-overdue-a'], 'reminder off');
  const a = [{ taskId: 'a', project: false, title: 'x', body: 'y' }];
  await showActivity(a); eq(state.shown.length, 0, 'activity off');
  await savePrefs({ ...(await getPrefs()), activity: true }); await showActivity(a); eq(state.shown.length, 1, 'activity on');
});

await test('permission is asked for once by itself, and again when a switch is turned on', async () => {
  state.granted = false; await notificationsAllowed(); await notificationsAllowed(); eq(state.asked, 1, 'once');
  await notificationsAllowed(true); eq(state.asked, 2, 'on request');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
