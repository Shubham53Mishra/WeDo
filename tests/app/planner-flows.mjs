// Daily Planner services (src/services/planner.ts, unchanged) against the real rules in the emulator.
// Run: node --import ./tests/app/register.mjs tests/app/planner-flows.mjs   (inside tests/with-emulator.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, setLogLevel, where } from 'firebase/firestore';
import { useDb } from './stubs/firebase.mjs';
import { mapTask } from '@/services/data';
import { addPlanTask, deletePlanTask, editPlanTask, setPlanTaskDone } from '@/services/planner';
import { createProject } from '@/services/projects';
import { mapProjectTask } from '@/services/projectTasks';
import { planDueAt } from '@/utils/planner';
import { projectProgress } from '@/utils/projects';

setLogLevel('silent');
const here = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(here, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-planner', firestore: { host: '127.0.0.1', port: 8181, rules } });

const results = [];
async function test(id, name, fn) {
  try {
    const n = await fn();
    results.push(true);
    console.log(`PASS ${id} ${name}${typeof n === 'number' ? ` (${n} checks)` : ''}`);
  } catch (e) {
    results.push(false);
    console.log(`FAIL ${id} ${name}\n     ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n     ')}`);
  }
}
const eq = (a, b, label) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${label}: got ${x}, expected ${y}`);
};

let seq = 0;
const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const admin = async (fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
async function user() {
  const uid = newId('u');
  await admin((db) => setDoc(doc(db, 'users', uid), {
    name: 'Test', email: `${uid}@example.com`, photoURL: null, photoPublicId: null, theme: 'light', createdAt: Date.now(),
  }));
  useDb(env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore());
  return uid;
}
const read = (uid, id) => admin(async (db) => (await getDoc(doc(db, 'users', uid, 'tasks', id))).data());
const asTask = async (uid, id) => {
  const d = await read(uid, id);
  return typeof d.projectId === 'string' ? mapProjectTask(id, d) : mapTask(id, d);
};
const projectTasks = (uid, pid) =>
  admin(async (db) => (await getDocs(query(collection(db, 'users', uid, 'tasks'), where('projectId', '==', pid)))).docs.map((d) => mapProjectTask(d.id, d.data())));
const historyKinds = (uid, pid) =>
  admin(async (db) => (await getDocs(query(collection(db, 'users', uid, 'projectHistory'), where('projectId', '==', pid))))
    .docs.map((d) => d.data()).sort((a, b) => a.at.toMillis() - b.at.toMillis()).map((e) => e.kind));
const projectInput = { name: 'Launch', description: '', status: 'active', startAt: null, dueAt: null, color: 'primary' };
const today = Date.now();

await test('PL1', 'A personal task is an ordinary all-day task for the chosen day', async () => {
  const uid = await user();
  const id = await addPlanTask(uid, today, { title: '  Call the bank ', description: ' ', priority: 'high', projectId: null });
  const t = await read(uid, id);
  eq([t.title, t.description, t.priority, t.category, t.dueAt, t.hasTime, t.completed, 'projectId' in t],
    ['Call the bank', '', 'high', 'personal', planDueAt(today), false, false, false], 'stored');
  return 1;
});

await test('PL2', 'A project task appears in its project, with an "added" history entry', async () => {
  const uid = await user();
  const pid = await createProject(uid, projectInput);
  const id = await addPlanTask(uid, today, { title: 'Write copy', description: '', priority: 'medium', projectId: pid });
  const t = await read(uid, id);
  eq([t.projectId, t.progress, t.dueAt, t.hasTime], [pid, 0, planDueAt(today), false], 'linked');
  eq((await projectTasks(uid, pid)).map((x) => x.id), [id], 'in project');
  eq(await historyKinds(uid, pid), ['created', 'added'], 'history');
  return 3;
});

await test('PL3', 'Completing a planned project task moves the project progress, and reopening brings it back', async () => {
  const uid = await user();
  const pid = await createProject(uid, projectInput);
  const a = await addPlanTask(uid, today, { title: 'A', description: '', priority: 'medium', projectId: pid });
  await addPlanTask(uid, today, { title: 'B', description: '', priority: 'low', projectId: pid });
  eq(projectProgress(await projectTasks(uid, pid)), 0, 'start');
  await setPlanTaskDone(uid, await asTask(uid, a), true);
  eq(projectProgress(await projectTasks(uid, pid)), 50, 'one of two done');
  await setPlanTaskDone(uid, await asTask(uid, a), false);
  eq(projectProgress(await projectTasks(uid, pid)), 0, 'reopened');
  eq((await historyKinds(uid, pid)).slice(-2), ['completed', 'reopened'], 'history');
  return 4;
});

await test('PL4', 'Personal tasks complete and reopen', async () => {
  const uid = await user();
  const id = await addPlanTask(uid, today, { title: 'Walk', description: '', priority: 'low', projectId: null });
  await setPlanTaskDone(uid, await asTask(uid, id), true);
  let t = await read(uid, id);
  eq([t.completed, typeof t.completedAt], [true, 'number'], 'done');
  await setPlanTaskDone(uid, await asTask(uid, id), false);
  t = await read(uid, id);
  eq([t.completed, t.completedAt], [false, null], 'reopened');
  return 2;
});

await test('PL5', 'Edit details, link to a project, move between projects, then make it personal again', async () => {
  const uid = await user();
  const p1 = await createProject(uid, projectInput);
  const p2 = await createProject(uid, { ...projectInput, name: 'Other' });
  const id = await addPlanTask(uid, today, { title: 'Plan', description: '', priority: 'low', projectId: null });
  await editPlanTask(uid, await asTask(uid, id), { title: 'Plan v2', description: 'More', priority: 'high', projectId: null });
  let t = await read(uid, id);
  eq([t.title, t.description, t.priority, 'projectId' in t], ['Plan v2', 'More', 'high', false], 'personal edit');
  await editPlanTask(uid, await asTask(uid, id), { title: 'Plan v3', description: 'More', priority: 'high', projectId: p1 });
  t = await read(uid, id);
  eq([t.title, t.projectId], ['Plan v3', p1], 'joined p1');
  await editPlanTask(uid, await asTask(uid, id), { title: 'Plan v4', description: 'More', priority: 'medium', projectId: p2 });
  t = await read(uid, id);
  eq([t.title, t.priority, t.projectId], ['Plan v4', 'medium', p2], 'moved to p2');
  await editPlanTask(uid, await asTask(uid, id), { title: 'Plan v5', description: 'More', priority: 'medium', projectId: null });
  t = await read(uid, id);
  eq([t.title, t.projectId], ['Plan v5', null], 'personal again');
  eq(await historyKinds(uid, p1), ['created', 'added', 'edited', 'removed'], 'p1 history');
  eq(await historyKinds(uid, p2), ['created', 'added', 'edited', 'removed'], 'p2 history');
  return 6;
});

await test('PL6', 'Delete a personal and a project task; the project records the deletion', async () => {
  const uid = await user();
  const pid = await createProject(uid, projectInput);
  const a = await addPlanTask(uid, today, { title: 'Personal', description: '', priority: 'low', projectId: null });
  const b = await addPlanTask(uid, today, { title: 'Project', description: '', priority: 'low', projectId: pid });
  await deletePlanTask(uid, await asTask(uid, a));
  await deletePlanTask(uid, await asTask(uid, b));
  eq([await read(uid, a), await read(uid, b)], [undefined, undefined], 'gone');
  eq((await historyKinds(uid, pid)).at(-1), 'deleted', 'recorded');
  return 2;
});

await test('PL7', "Another user can't read or change a planned task", async () => {
  const owner = await user();
  const id = await addPlanTask(owner, today, { title: 'Mine', description: '', priority: 'low', projectId: null });
  const other = env.authenticatedContext('intruder', { email: 'i@example.com' }).firestore();
  let refused = 0;
  for (const attempt of [
    () => getDoc(doc(other, 'users', owner, 'tasks', id)),
    () => setDoc(doc(other, 'users', owner, 'tasks', id), { title: 'x' }, { merge: true }),
  ]) {
    try { await attempt(); } catch (e) { if (e.code === 'permission-denied') refused++; else throw e; }
  }
  eq(refused, 2, 'both refused');
  return 1;
});

const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad} passed, ${bad} failed`);
await env.cleanup();
process.exit(bad ? 1 : 0);
