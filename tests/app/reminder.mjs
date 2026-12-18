// Daily planner reminder rules (src/utils/reminder.ts) with stand-ins for expo-notifications and AsyncStorage.
// Run: node --import ./tests/app/register.mjs tests/app/reminder.mjs
import {
  changeReminderTime, DEFAULT_REMINDER, disableReminder, enableReminder, loadReminder, parseReminder,
  REMINDER_ID, REMINDER_KIND, reminderLabel, syncReminder,
} from '@/utils/reminder';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
};

/** A phone: its notification permission, what's scheduled, and saved storage (which survives a "restart"). */
function phone({ permission = 'undetermined', allowOnAsk = true, others = [] } = {}) {
  const state = { permission, asked: 0, scheduled: [...others], saved: null };
  const api = {
    permission: async () => state.permission,
    request: async () => {
      state.asked++;
      state.permission = allowOnAsk ? 'granted' : 'denied';
      return allowOnAsk;
    },
    scheduled: async () => state.scheduled.map((n) => ({ identifier: n.identifier, kind: n.kind })),
    cancel: async (id) => {
      state.scheduled = state.scheduled.filter((n) => n.identifier !== id);
    },
    scheduleDaily: async (identifier, hour, minute) => {
      state.scheduled.push({ identifier, kind: REMINDER_KIND, hour, minute });
      return identifier;
    },
  };
  const store = { get: async () => state.saved, set: async (v) => { state.saved = v; } };
  const ours = () => state.scheduled.filter((n) => n.kind === REMINDER_KIND || n.identifier === REMINDER_ID);
  return { state, api, store, ours };
}

await test('turning it on asks for permission once and schedules one daily reminder at the chosen time', async () => {
  const p = phone();
  const r = await enableReminder(p.api, p.store, 7, 45);
  eq(r.status, 'on', 'status');
  eq(p.state.asked, 1, 'asked once');
  eq(p.ours().map((n) => [n.identifier, n.hour, n.minute]), [[REMINDER_ID, 7, 45]], 'one reminder');
});

await test('any time of day is accepted, invalid times are refused', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 0, 0);
  eq(p.ours()[0].hour, 0, 'midnight');
  await enableReminder(p.api, p.store, 23, 59);
  eq([p.ours()[0].hour, p.ours()[0].minute], [23, 59], 'last minute');
  let threw = 0;
  for (const [h, m] of [[24, 0], [-1, 0], [8, 60], [8.5, 0]]) {
    try { await enableReminder(p.api, p.store, h, m); } catch { threw++; }
  }
  eq(threw, 4, 'invalid refused');
  eq(p.ours().length, 1, 'still one');
});

await test('changing the time replaces the reminder: never two', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 8, 0);
  await changeReminderTime(p.api, p.store, 21, 15);
  await changeReminderTime(p.api, p.store, 6, 5);
  eq(p.ours().map((n) => [n.hour, n.minute]), [[6, 5]], 'only the latest');
});

await test('changing the time while off only remembers it', async () => {
  const p = phone({ permission: 'granted' });
  const r = await changeReminderTime(p.api, p.store, 10, 30);
  eq([r.status, p.ours().length], ['off', 0], 'nothing scheduled');
  eq(await loadReminder(p.store), { enabled: false, hour: 10, minute: 30 }, 'time kept');
});

await test('turning it off cancels it and keeps the chosen time', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 9, 0);
  const r = await disableReminder(p.api, p.store);
  eq([r.status, p.ours().length], ['off', 0], 'cancelled');
  eq(await loadReminder(p.store), { enabled: false, hour: 9, minute: 0 }, 'time kept');
});

await test('permission denied: nothing is scheduled and it stays off', async () => {
  const p = phone({ allowOnAsk: false });
  const r = await enableReminder(p.api, p.store, 8, 0);
  eq([r.status, r.settings.enabled, p.ours().length], ['denied', false, 0], 'denied');
});

await test("other projects' notifications in Expo Go are never touched", async () => {
  const other = { identifier: 'someone-else', kind: 'their-thing' };
  const p = phone({ permission: 'granted', others: [other] });
  await enableReminder(p.api, p.store, 8, 0);
  await disableReminder(p.api, p.store);
  eq(p.state.scheduled, [other], 'left alone');
});

await test('restart: the saved time is kept and exactly one reminder is scheduled again', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 7, 30);
  p.state.scheduled = []; // e.g. scheduled notifications lost on a reinstall
  let r = await syncReminder(p.api, p.store);
  eq([r.status, p.ours().map((n) => [n.hour, n.minute])], ['on', [[7, 30]]], 'rescheduled');
  r = await syncReminder(p.api, p.store);
  r = await syncReminder(p.api, p.store);
  eq(p.ours().length, 1, 'still one after more restarts');
});

await test('restart cleans up duplicates and leftovers from an older version', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 7, 30);
  p.state.scheduled.push({ identifier: 'old-random-id', kind: REMINDER_KIND, hour: 9, minute: 0 });
  await syncReminder(p.api, p.store);
  eq(p.ours().map((n) => [n.identifier, n.hour, n.minute]), [[REMINDER_ID, 7, 30]], 'one, the saved one');
});

await test('restart after notifications were blocked: nothing scheduled, setting kept, reported as denied', async () => {
  const p = phone({ permission: 'granted' });
  await enableReminder(p.api, p.store, 7, 30);
  p.state.permission = 'denied';
  const r = await syncReminder(p.api, p.store);
  eq([r.status, p.ours().length, (await loadReminder(p.store)).enabled], ['denied', 0, true], 'blocked');
});

await test('saved settings: unreadable or missing values fall back to the defaults', async () => {
  eq(parseReminder(null), DEFAULT_REMINDER, 'missing');
  eq(parseReminder('not json'), DEFAULT_REMINDER, 'garbage');
  eq(parseReminder('{"enabled":true,"hour":25,"minute":0}'), DEFAULT_REMINDER, 'bad hour');
  eq(parseReminder('{"enabled":true,"hour":6,"minute":15}'), { enabled: true, hour: 6, minute: 15 }, 'valid');
});

await test('time labels', async () => {
  eq([reminderLabel(0, 5), reminderLabel(8, 0), reminderLabel(12, 30), reminderLabel(23, 59)],
    ['12:05 AM', '8:00 AM', '12:30 PM', '11:59 PM'], 'labels');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
