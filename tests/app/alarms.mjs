// The phone's own notifications (src/utils/alarms.ts), against a stand-in for Android's alarm list.
// Run: node --import ./tests/app/register.mjs tests/app/alarms.mjs
import {
  alarmChanges, alarmId, alarmKey, DEFAULT_PREFS, MAX_ALARMS, parsePrefs, reminderError, suggestReminder, taskActivity, taskHref, wantedAlarms,
} from '@/utils/alarms';

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
const eq = (a, b, what) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
};
const MIN = 60000, HOUR = 60 * MIN;
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(27, 12);
const ALL = { ...DEFAULT_PREFS, upcoming: true };
const task = (o = {}) => ({ id: 't1', title: 'Call the bank', dueAt: at(27, 18), hasTime: true, completed: false, remindAt: null, ...o });

/** Android: keeps alarms by id, shows each at its time, and keeps them over an app restart. */
function phone() {
  let set = new Map();
  const shown = [];
  return {
    shown, set: () => [...set.values()], ids: () => [...set.keys()].sort(),
    others: (id) => set.set(id, { id, at: Infinity }),
    sync(tasks, prefs, now, complete = true) {
      const list = [...set.values()].map((a) => ({ identifier: a.id, taskId: a.taskId, key: a.title ? alarmKey(a) : undefined }));
      const c = alarmChanges(list, wantedAlarms(tasks, prefs, now), new Set(tasks.map((t) => t.id)), complete, now);
      c.cancel.forEach((id) => set.delete(id));
      c.add.forEach((a) => set.set(a.id, a));
      return c.cancel.length + c.add.length;
    },
    runTo(now) {
      for (const a of [...set.values()].sort((x, y) => x.at - y.at)) if (a.at <= now) { shown.push([a.type, a.at]); set.delete(a.id); }
    },
  };
}

await test('the saved reminder fires at exactly the saved time, once', () => {
  const p = phone(); const t = task({ remindAt: at(27, 17, 32) });
  p.sync([t], DEFAULT_PREFS, NOW);
  p.runTo(at(27, 17, 31)); eq(p.shown, [], 'not early');
  p.runTo(at(27, 17, 32)); eq(p.shown, [['remind', at(27, 17, 32)]], 'on time');
  for (let i = 0; i < 5; i++) p.sync([t], DEFAULT_PREFS, at(27, 17, 32) + i * 1000);
  p.runTo(at(28, 20)); eq(p.shown.map((s) => s[0]), ['remind', 'overdue'], 'no repeat');
});

await test('coming up and overdue use the due time; upcoming follows the chosen lead time', () => {
  for (const [mins, h, m] of [[10, 17, 50], [30, 17, 30], [60, 17, 0]]) {
    eq(wantedAlarms([task()], { ...ALL, upcomingMins: mins }, NOW).map((a) => [a.type, a.at]), [['upcoming', at(27, h, m)], ['overdue', at(27, 18)]], `${mins}`);
  }
  eq(wantedAlarms([task()], { ...ALL, upcomingMins: 60 }, NOW)[0].body, 'Due in 1 hour, at 6:00 PM.', 'text');
});

await test('a task without a time is overdue at 9 AM the next day, never upcoming', () => {
  eq(wantedAlarms([task({ hasTime: false, dueAt: at(27, 0) })], ALL, NOW).map((a) => [a.type, a.at, a.body]), [['overdue', at(28, 9), 'It was due on Dec 27.']], 'all-day');
});

await test('two in the same minute become one, the saved reminder first', () => {
  eq(wantedAlarms([task({ remindAt: at(27, 18) })], DEFAULT_PREFS, NOW).map((a) => a.type), ['remind'], 'with overdue');
  eq(wantedAlarms([task({ remindAt: at(27, 17, 30) })], ALL, NOW).map((a) => a.type), ['remind', 'overdue'], 'with upcoming');
});

await test('each switch works on its own', () => {
  const t = [task({ remindAt: at(27, 15) })];
  const types = (o) => wantedAlarms(t, { ...ALL, ...o }, NOW).map((a) => a.type);
  eq(types({}), ['remind', 'upcoming', 'overdue'], 'all');
  eq(types({ reminders: false }), ['upcoming', 'overdue'], 'reminders off');
  eq(types({ upcoming: false }), ['remind', 'overdue'], 'upcoming off');
  eq(types({ overdue: false }), ['remind', 'upcoming'], 'overdue off');
  const p = phone(); p.sync(t, ALL, NOW); p.sync(t, { ...ALL, reminders: false, upcoming: false, overdue: false }, NOW);
  eq(p.ids(), [], 'turning them off cancels what was set');
});

await test('editing moves the alarms; completing or deleting cancels them; reopening sets them again', () => {
  const p = phone(); const t = task({ remindAt: at(27, 17) });
  p.sync([t], DEFAULT_PREFS, NOW);
  p.sync([{ ...t, remindAt: at(27, 16), dueAt: at(27, 19) }], DEFAULT_PREFS, NOW);
  eq(p.set().map((a) => a.at).sort(), [at(27, 16), at(27, 19)], 'moved, nothing left at the old times');
  p.sync([{ ...t, remindAt: null }], DEFAULT_PREFS, NOW);
  eq(p.ids(), [alarmId('overdue', 't1')], 'reminder removed');
  p.sync([{ ...t, completed: true }], DEFAULT_PREFS, NOW); eq(p.ids(), [], 'completed');
  p.sync([t], DEFAULT_PREFS, NOW); eq(p.ids().length, 2, 'reopened');
  p.sync([], DEFAULT_PREFS, NOW); eq(p.ids(), [], 'deleted');
});

await test('running again changes nothing; a new title updates the text', () => {
  const p = phone(); const t = task({ remindAt: at(27, 17) });
  eq(p.sync([t], ALL, NOW), 3, 'first'); eq(p.sync([t], ALL, NOW + MIN), 0, 'second');
  p.sync([{ ...t, title: 'Call them' }], ALL, NOW);
  eq(p.set().every((a) => a.title.endsWith(': Call them')), true, 'renamed'); eq(p.ids().length, 3, 'same count');
});

await test('an alarm that is due this very second is not cancelled by the app opening', () => {
  const p = phone(); const t = task({ remindAt: at(27, 17) });
  p.sync([t], DEFAULT_PREFS, NOW); p.sync([t], DEFAULT_PREFS, at(27, 17) + 500);
  p.runTo(at(27, 17) + 600); eq(p.shown.length, 1, 'shown once');
});

await test('starting offline with no tasks loaded keeps the alarms; the full list then cleans up', () => {
  const p = phone(); p.sync([task({ remindAt: at(27, 17) })], DEFAULT_PREFS, NOW);
  p.sync([], DEFAULT_PREFS, NOW, false); eq(p.ids().length, 2, 'kept');
  p.sync([], DEFAULT_PREFS, NOW, true); eq(p.ids().length, 0, 'gone');
});

await test('the daily reminder and other apps are never touched', () => {
  const p = phone(); p.others('wedo-daily-planner-reminder'); p.others('someone-else');
  p.sync([task()], ALL, NOW); p.sync([], ALL, NOW);
  eq(p.ids(), ['someone-else', 'wedo-daily-planner-reminder'], 'left alone');
});

await test('only the soonest alarms are set, and later ones follow', () => {
  const many = Array.from({ length: 300 }, (_, i) => task({ id: `t${i}`, dueAt: NOW + (i + 1) * HOUR }));
  const p = phone(); p.sync(many, DEFAULT_PREFS, NOW); eq(p.ids().length, MAX_ALARMS, 'capped');
  p.runTo(NOW + 50 * HOUR); p.sync(many, DEFAULT_PREFS, NOW + 50 * HOUR + 5 * MIN);
  eq(Math.max(...p.set().map((a) => a.at)), NOW + 250 * HOUR, 'topped up');
});

await test('nothing is set for the past', () => {
  eq(alarmChanges([], wantedAlarms([task({ dueAt: at(27, 9), remindAt: at(27, 8) })], ALL, NOW), new Set(), true, NOW).add, [], 'past');
});

await test('activity: added, completed and a changed time are announced; other changes are not', () => {
  const say = (was, t, pending = true) => taskActivity(was && new Map(was.map((x) => [x.id, x])), [{ task: t, pending }], NOW).map((a) => [a.title, a.body]);
  const t = task();
  eq(say([], t), [['Task added: Call the bank', 'Due today at 6:00 PM.']], 'added');
  eq(say([], task({ remindAt: at(27, 17, 32) })), [['Task added: Call the bank', 'Due today at 6:00 PM. Reminder today at 5:32 PM.']], 'with reminder');
  eq(say([t], { ...t, completed: true }), [['Task completed: Call the bank', 'Well done.']], 'completed');
  eq(say([t], { ...t, dueAt: at(28, 10) }), [['Task updated: Call the bank', 'Due on Dec 28 at 10:00 AM.']], 'moved');
  eq(say([{ ...t, remindAt: at(27, 17) }], t), [['Task updated: Call the bank', 'Due today at 6:00 PM. Reminder removed.']], 'reminder off');
  eq(say([t], { ...t, title: 'Other' }), [], 'title only');
  eq(say([{ ...t, completed: true }], t), [], 'reopened');
  eq(say([], t, false), [], 'from another phone');
  eq(say(null, t), [], 'first load');
});

await test('saved switches: defaults on except upcoming; bad values fall back', () => {
  eq(parsePrefs(null), DEFAULT_PREFS, 'none'); eq(parsePrefs('{{'), DEFAULT_PREFS, 'garbage'); eq(parsePrefs('null'), DEFAULT_PREFS, 'null');
  eq([DEFAULT_PREFS.reminders, DEFAULT_PREFS.upcoming, DEFAULT_PREFS.overdue, DEFAULT_PREFS.activity], [true, false, true, true], 'defaults');
  eq(parsePrefs('{"overdue":false,"upcomingMins":7,"activity":"no"}'), { ...DEFAULT_PREFS, overdue: false }, 'partial');
});

await test('the form suggests a time ahead and refuses a new one in the past', () => {
  eq(suggestReminder(at(27, 18), true, NOW), at(27, 17, 30), '30 minutes before');
  eq(suggestReminder(NOW + 10 * MIN, true, NOW), NOW + 10 * MIN, 'soon: at the due time');
  eq(suggestReminder(at(28, 0), false, NOW), at(28, 9), 'all-day: 9 AM');
  eq(suggestReminder(at(20, 9), true, NOW) > NOW, true, 'overdue task: still ahead');
  eq(reminderError(NOW - MIN, null, NOW) !== null, true, 'new in the past');
  eq([reminderError(NOW - MIN, NOW - MIN, NOW), reminderError(null, null, NOW), reminderError(NOW + MIN, null, NOW)], [null, null, null], 'fine');
});

await test('a tap opens the task, its project version, or the overdue list', () => {
  eq(taskHref({ kind: 'wedo-task', taskId: 'abc', project: '' }), { pathname: '/task/[id]', params: { id: 'abc' } }, 'task');
  eq(taskHref({ kind: 'wedo-task', taskId: 'abc', project: '1' }).pathname, '/projects/task/[id]', 'project');
  eq(taskHref({ kind: 'wedo-task', taskId: '../x' }), taskHref({ kind: 'wedo-task' }), 'bad id: the list');
  eq([taskHref({ kind: 'other' }), taskHref(null)], [null, null], 'not ours');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
