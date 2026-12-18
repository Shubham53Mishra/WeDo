// Home's Projects section: the selectors it shares with Profile → Projects. Pure functions, no emulator.
// Run: node --import ./tests/app/register.mjs tests/app/home-projects.mjs
import { currentProjects, HOME_PROJECTS, liveProjects, projectProgress, taskTally, tasksOf } from '@/utils/projects';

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

const project = (id, o = {}) => ({
  id, name: id, description: '', status: 'active', startAt: null, dueAt: null, color: 'primary',
  createdAt: 1, completedAt: null, state: 'live', deletedAt: null, deleteTasks: null, historyId: 'h', ...o,
});
const task = (id, projectId, o = {}) => ({ id, projectId, title: id, completed: false, progress: 0, dueAt: 1, ...o });

const all = [
  project('a', { dueAt: 300 }),
  project('b', { dueAt: 100, status: 'planning' }),
  project('c', { dueAt: 200, status: 'on_hold' }),
  project('d', { dueAt: 50, status: 'completed', completedAt: 5 }),
  project('e', { dueAt: 10, state: 'archived', deletedAt: 5 }),
  project('f', { dueAt: 20, state: 'deleting', deletedAt: 5, deleteTasks: true }),
  project('g', { dueAt: 400 }),
  project('h', { createdAt: 9 }), // no deadline: last
];

test('Home shows at most 3 current projects, nearest deadline first', () => {
  eq(currentProjects(all).slice(0, HOME_PROJECTS).map((p) => p.id), ['b', 'c', 'a'], 'shown');
  eq(HOME_PROJECTS, 3, 'limit');
});

test('completed, archived and deleting projects are never shown as current', () => {
  const ids = currentProjects(all).map((p) => p.id);
  for (const hidden of ['d', 'e', 'f']) if (ids.includes(hidden)) throw new Error(`${hidden} shown`);
  eq(ids, ['b', 'c', 'a', 'g', 'h'], 'current');
});

test('parity: Home uses the same live list as Profile → Projects', () => {
  const live = liveProjects(all);
  eq(live.map((p) => p.id), ['d', 'b', 'c', 'a', 'g', 'h'], 'live, by deadline');
  // Every project Home shows is in the Projects list, in the same order.
  eq(currentProjects(all).map((p) => p.id), live.filter((p) => p.status !== 'completed').map((p) => p.id), 'same order');
});

test('empty state: no current projects with only finished or deleted ones', () => {
  eq(currentProjects([]).length, 0, 'none');
  eq(currentProjects([all[3], all[4], all[5]]).length, 0, 'none current');
});

test('a newly created project appears immediately', () => {
  const fresh = project('new', { status: 'planning', createdAt: 99 });
  eq(currentProjects([...all, fresh]).map((p) => p.id).includes('new'), true, 'listed');
  eq(currentProjects([fresh]).slice(0, HOME_PROJECTS).map((p) => p.id), ['new'], 'on its own');
});

test('card numbers: percentage and "done/total tasks"', () => {
  const ts = [task('1', 'a', { completed: true }), task('2', 'a', { progress: 50 }), task('3', 'a'), task('4', 'b')];
  const mine = tasksOf(ts, 'a');
  eq(taskTally(mine), { done: 1, total: 3 }, 'tally');
  eq(projectProgress(mine), 50, 'percent');
  eq(taskTally([]), { done: 0, total: 0 }, 'no tasks');
  eq(projectProgress([]), null, 'no tasks percent');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
