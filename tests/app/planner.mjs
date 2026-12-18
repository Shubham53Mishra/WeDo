// Daily Planner: which tasks belong to a day, the counts, and the date-wise history. Pure, no emulator.
// Run: node --import ./tests/app/register.mjs tests/app/planner.mjs
import { canPlan, pastPlans, planCounts, planDueAt, planFor, planTasks, shiftDay } from '@/utils/planner';
import { addDays, startOfDay } from '@/utils/date';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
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

const now = new Date(2026, 11, 18, 15, 30).getTime();
const today = startOfDay(now).getTime();
const day = (n, h = 0) => addDays(today, n).getTime() + h * 3600000;
const task = (id, o = {}) => ({
  id, title: id, description: '', priority: 'medium', category: 'personal', dueAt: today, hasTime: false,
  completed: false, completedAt: null, imageUrl: null, imagePublicId: null, createdAt: 1, ...o,
});
const project = (id, state = 'live') => ({ id, name: id, state, status: 'active' });

test("today's plan holds only today's tasks, not past or future ones", () => {
  const all = [task('t1'), task('t2', { dueAt: day(0, 22) }), task('y', { dueAt: day(-1) }), task('n', { dueAt: day(1) })];
  eq(planFor(all, now).map((t) => t.id).sort(), ['t1', 't2'], 'today');
  eq(planFor(all, day(-1)).map((t) => t.id), ['y'], 'yesterday');
  eq(planFor(all, day(1)).map((t) => t.id), ['n'], 'tomorrow');
});

test('open tasks first by priority, completed ones last', () => {
  const all = [
    task('done', { completed: true, completedAt: 5, priority: 'high' }),
    task('low', { priority: 'low' }),
    task('high', { priority: 'high' }),
    task('med'),
  ];
  eq(planFor(all, now).map((t) => t.id), ['high', 'med', 'low', 'done'], 'order');
});

test('total, pending and done', () => {
  const plan = [task('a', { completed: true, completedAt: 1 }), task('b'), task('c')];
  eq(planCounts(plan), { total: 3, done: 1, pending: 2 }, 'counts');
  eq(planCounts([]), { total: 0, done: 0, pending: 0 }, 'empty');
});

test('project tasks of live projects are included once; deleted projects are left out', () => {
  const ordinary = [task('o')];
  const projectTasks = [task('p1', { projectId: 'L', progress: 0 }), task('p2', { projectId: 'A', progress: 0 })];
  const ids = planTasks({ tasks: ordinary, projectTasks, projects: [project('L'), project('A', 'archived')] }).map((t) => t.id);
  eq(ids, ['o', 'p1'], 'plan tasks');
});

test('previous days: newest first, with their own counts, today and future excluded', () => {
  const all = [
    task('a', { dueAt: day(-1), completed: true, completedAt: 1 }),
    task('b', { dueAt: day(-1) }),
    task('c', { dueAt: day(-3), completed: true, completedAt: 1 }),
    task('d'),
    task('e', { dueAt: day(2) }),
  ];
  eq(pastPlans(all, now), [
    { day: day(-1), total: 2, done: 1, pending: 1 },
    { day: day(-3), total: 1, done: 1, pending: 0 },
  ], 'history');
  eq(pastPlans(all, now, 1).length, 1, 'limit');
});

test('new tasks are all-day at the start of the chosen day; past days are read-only', () => {
  eq(planDueAt(now), today, 'due at start of day');
  eq(canPlan(now, now), true, 'today');
  eq(canPlan(day(1), now), true, 'tomorrow');
  eq(canPlan(day(-1, 23), now), false, 'yesterday');
  eq(shiftDay(today, -1), day(-1), 'previous day');
  eq(shiftDay(today, 1), day(1), 'next day');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
