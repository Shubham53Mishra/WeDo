// Step 3: the app's own project services (src/services/*.ts, unchanged) against the new rules in the emulator.
// Run: node --import ./tests/app/register.mjs tests/app/flows.mjs   (inside tests/with-emulator.js)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, setLogLevel, where, writeBatch } from 'firebase/firestore';
import { useDb } from './stubs/firebase.mjs';
import { deleted as deletedImages } from './stubs/images.mjs';
import { mapTask } from '@/services/data';
import { archiveProject, createProject, deleteUpdate, editProject, editUpdate, postUpdate, startProjectDeletion } from '@/services/projects';
import {
  createProjectTask, deleteProjectTask, editProjectTask, finishMove, joinProject, leaveProject, mapProjectTask,
  moveProjectTask, setProjectTaskCompleted, setProjectTaskProgress, splitTasks,
} from '@/services/projectTasks';
import { finishProjectDeletion, unlinkArchivedTasks } from '@/services/projectDeletion';
import { projectProgress } from '@/utils/projects';

setLogLevel('silent');
const here = path.dirname(fileURLToPath(import.meta.url));
const rules = fs.readFileSync(path.join(here, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-flows', firestore: { host: '127.0.0.1', port: 8181, rules } });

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
const refused = async (p, label) => {
  try { await p; } catch (e) { if (e.code === 'permission-denied') return; throw e; }
  throw new Error(`should be refused: ${label}`);
};

let seq = 0;
const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const admin = async (fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
const task = (o = {}) => ({
  title: 'Sample task', description: '', priority: 'medium', category: 'work', dueAt: Date.now(), hasTime: true,
  completed: false, completedAt: null, imageUrl: null, imagePublicId: null, createdAt: Date.now(), ...o,
});
/** A signed-in user whose emulator connection the app code now uses. */
async function user() {
  const uid = newId('u');
  await admin((db) => setDoc(doc(db, 'users', uid), {
    name: 'Test', email: `${uid}@example.com`, photoURL: null, photoPublicId: null, theme: 'light', createdAt: Date.now(),
  }));
  useDb(env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore());
  return uid;
}
const read = (uid, col, id) => admin(async (db) => (await getDoc(doc(db, 'users', uid, col, id))).data());
const all = (uid, col, pid) => admin(async (db) => (await getDocs(pid ? query(collection(db, 'users', uid, col), where('projectId', '==', pid)) : collection(db, 'users', uid, col))).docs.map((d) => ({ id: d.id, ...d.data() })));
const history = async (uid, pid) => (await all(uid, 'projectHistory', pid)).sort((a, b) => a.at.toMillis() - b.at.toMillis());
const project = async (uid, id) => ({ id, ...(await read(uid, 'projects', id)), deletedAt: null });
const ptask = async (uid, id) => mapProjectTask(id, await read(uid, 'tasks', id));
const input = { name: 'Website redesign', description: 'New site', status: 'planning', startAt: 1000, dueAt: 9e12, color: 'primary' };
const taskInput = { title: 'Homepage copy', description: '', priority: 'high', category: 'work', dueAt: Date.now(), hasTime: true, imageUrl: null, imagePublicId: null };

await test('R1', 'Calendar, Tasks and Analytics get exactly the same ordinary tasks as before; project tasks never appear', async () => {
  const docs = [
    { id: 'a', d: task({ title: 'A' }) },
    { id: 'p', d: task({ title: 'In project', projectId: 'P', progress: 30, historyId: 'h' }) },
    { id: 'b', d: { title: 'Old task without image fields', description: '', priority: 'low', category: 'health', dueAt: 5, hasTime: false, completed: true, completedAt: 6, createdAt: 1 } },
    { id: 'left', d: task({ title: 'Left a project', projectId: null, progress: 70, historyId: 'h' }) },
    { id: 'moving', d: task({ title: 'Moving', projectId: null, moveTo: 'Q', historyId: 'h' }) },
  ];
  const s = splitTasks(docs);
  eq(s.tasks, docs.filter((x) => x.id !== 'p').map((x) => mapTask(x.id, x.d)), 'ordinary tasks, same shape and order');
  eq(s.tasks.map((t) => Object.keys(t).sort()), s.tasks.map(() => Object.keys(mapTask('x', task())).sort()), 'no new fields');
  eq(s.projectTasks.map((t) => [t.id, t.progress]), [['p', 30]], 'project tasks');
  eq(s.moves, [{ taskId: 'moving', title: 'Moving', moveTo: 'Q' }], 'pending moves');
  return 4;
});

await test('P1', 'Create a project, edit it, change its status: each saved with its history entry', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  let p = await project(uid, pid);
  eq([p.state, p.status, p.completedAt], ['live', 'planning', null], 'created');
  await editProject(uid, p, { name: 'Site 2', dueAt: 9.5e12 });
  p = await project(uid, pid);
  await editProject(uid, p, { status: 'completed' });
  p = await project(uid, pid);
  if (typeof p.completedAt !== 'number') throw new Error('completedAt not set');
  await editProject(uid, p, { status: 'active' });
  p = await project(uid, pid);
  await editProject(uid, p, { name: 'Site 2' }); // nothing changed: nothing saved
  const h = await history(uid, pid);
  eq(h.map((e) => [e.kind, e.fields, e.from, e.to, e.title]), [
    ['created', [], null, 'planning', 'Website redesign'],
    ['edited', ['name', 'dueAt'], null, null, 'Site 2'],
    ['status', ['status', 'completedAt'], 'planning', 'completed', 'Site 2'],
    ['status', ['status', 'completedAt'], 'completed', 'active', 'Site 2'],
  ], 'history');
  eq([p.completedAt, p.historyId], [null, h[3].id], 'project points at its newest entry');
  return 6;
});

await test('T1', 'Tasks inside a project: add, edit, progress, complete at 60% and reopen restores 60%', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  const tid = await createProjectTask(uid, pid, { ...taskInput, progress: 0 });
  const t2 = await createProjectTask(uid, pid, { ...taskInput, title: 'Second', progress: 0 });
  await editProjectTask(uid, await ptask(uid, tid), { title: 'Homepage copy v2', priority: 'low', imageUrl: null, imagePublicId: null });
  // A reminder is saved, moved and removed like any other field, each with its history entry.
  for (const remindAt of [Date.now() + 60000, Date.now() + 120000, null]) {
    const { title, description, priority, category, dueAt, hasTime } = await ptask(uid, tid);
    await editProjectTask(uid, await ptask(uid, tid), { title, description, priority, category, dueAt, hasTime, remindAt, imageUrl: null, imagePublicId: null });
    if ((await ptask(uid, tid)).remindAt !== remindAt) throw new Error('reminder not saved');
  }
  await setProjectTaskProgress(uid, await ptask(uid, tid), 40);
  await setProjectTaskProgress(uid, await ptask(uid, tid), 60);
  await setProjectTaskCompleted(uid, await ptask(uid, tid), true);
  let both = [await ptask(uid, tid), await ptask(uid, t2)];
  eq([both[0].progress, projectProgress(both)], [60, 50], 'completed counts as 100%');
  await setProjectTaskCompleted(uid, await ptask(uid, tid), false);
  both = [await ptask(uid, tid), await ptask(uid, t2)];
  eq([both[0].progress, both[0].completed, projectProgress(both)], [60, false, 30], 'reopened: 60% is back');
  await refused(setProjectTaskProgress(uid, { ...(await ptask(uid, tid)), projectId: 'nope' }, 10), 'progress through a wrong project');
  const h = (await history(uid, pid)).filter((e) => e.itemId === tid);
  eq(h.map((e) => [e.kind, e.fields, e.from, e.to]), [
    ['added', [], null, null],
    ['edited', ['title', 'priority'], null, null],
    ['edited', ['remindAt'], null, null],
    ['edited', ['remindAt'], null, null],
    ['edited', ['remindAt'], null, null],
    ['progress', ['progress'], 0, 40],
    ['progress', ['progress'], 40, 60],
    ['completed', ['completed', 'completedAt'], null, null],
    ['reopened', ['completed', 'completedAt'], null, null],
  ], 'task history');
  eq(projectProgress([]), null, 'no tasks yet');
  return 6;
});

await test('T2', 'An ordinary task joins, leaves with its progress, and a project task is deleted with an entry', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  await admin((db) => setDoc(doc(db, 'users', uid, 'tasks', 'old'), { title: 'Legacy', description: '', priority: 'medium', category: 'work', dueAt: 5, hasTime: false, completed: false, completedAt: null, createdAt: Date.now() }));
  await joinProject(uid, { id: 'old', title: 'Legacy' }, pid);
  await editProjectTask(uid, await ptask(uid, 'old'), { title: 'Legacy', imageUrl: null, imagePublicId: null, hasTime: true });
  await setProjectTaskProgress(uid, await ptask(uid, 'old'), 35);
  await leaveProject(uid, await ptask(uid, 'old'));
  const back = await read(uid, 'tasks', 'old');
  eq([back.projectId, back.progress, 'imageUrl' in back, back.hasTime], [null, 35, false, true], 'ordinary again, progress kept');
  const gone = await createProjectTask(uid, pid, { ...taskInput, imageUrl: 'https://res.cloudinary.com/dedht2hi3/image/upload/v1/x.jpg', imagePublicId: `wedo/users/${uid}/task/abc`, progress: 0 });
  await deleteProjectTask(uid, await ptask(uid, gone));
  eq([await read(uid, 'tasks', gone), deletedImages.includes(`wedo/users/${uid}/task/abc`)], [undefined, true], 'deleted with its image');
  const h = await history(uid, pid);
  eq(h.slice(1).map((e) => [e.kind, e.itemId, e.fields]), [
    ['added', 'old', []], ['edited', 'old', ['hasTime']], ['progress', 'old', ['progress']], ['removed', 'old', []],
    ['added', gone, []], ['deleted', gone, []],
  ], 'history');
  eq(h[h.length - 1].id, `${gone}_deleted`, 'deletion entry id');
  return 4;
});

await test('M1', 'Moving a task: two recorded steps; to a deleted project it stays ordinary; an interrupted move finishes', async () => {
  const uid = await user();
  const a = await createProject(uid, input);
  const b = await createProject(uid, { ...input, name: 'Mobile app' });
  const tid = await createProjectTask(uid, a, { ...taskInput, progress: 0 });
  await setProjectTaskProgress(uid, await ptask(uid, tid), 25);
  eq(await moveProjectTask(uid, await ptask(uid, tid), b), 'moved', 'moved');
  let t = await read(uid, 'tasks', tid);
  eq([t.projectId, t.progress, t.moveTo, t.title], [b, 25, null, 'Homepage copy'], 'now in B, details kept');
  eq([(await history(uid, a)).pop().kind, (await history(uid, b)).pop().kind], ['removed', 'added'], 'one entry in each');
  // Interrupted after step 1, then the app opens again.
  await leaveProject(uid, await ptask(uid, tid), a);
  eq((await read(uid, 'tasks', tid)).moveTo, a, 'remembers where it was going');
  eq(await finishMove(uid, tid, a), 'moved', 'finished later');
  // The destination is deleted between the steps.
  const c = await createProject(uid, { ...input, name: 'Gone' });
  await leaveProject(uid, await ptask(uid, tid), c);
  await startProjectDeletion(uid, await project(uid, c));
  eq(await finishMove(uid, tid, c), 'stayed', 'stays ordinary');
  t = await read(uid, 'tasks', tid);
  eq([t.projectId, t.moveTo, t.progress], [null, null, 25], 'ordinary, nothing lost');
  return 7;
});

await test('U1', 'Updates: post, edit and delete, each with its entry', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  await postUpdate(uid, pid, { worked: '  Wrote copy ', tasks: ['Homepage copy'], blockers: '', next: 'Review' });
  const [u] = await all(uid, 'projectUpdates', pid);
  eq([u.worked, u.tasks, u.next], ['Wrote copy', ['Homepage copy'], 'Review'], 'posted, trimmed');
  const mapped = { ...u, createdAt: u.createdAt };
  await editUpdate(uid, mapped, { blockers: 'Waiting for photos', worked: 'Wrote copy' });
  await deleteUpdate(uid, { ...mapped, projectId: pid });
  eq((await all(uid, 'projectUpdates', pid)).length, 0, 'deleted');
  eq((await history(uid, pid)).slice(1).map((e) => [e.itemType, e.kind, e.fields]), [
    ['update', 'added', []], ['update', 'edited', ['blockers']], ['update', 'deleted', []],
  ], 'history');
  return 3;
});

await test('D1', '"Keep the work": archived, tasks back to ordinary with progress unchanged, updates and history kept', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  const tid = await createProjectTask(uid, pid, { ...taskInput, progress: 0 });
  await setProjectTaskProgress(uid, await ptask(uid, tid), 80);
  await postUpdate(uid, pid, { worked: 'Did it', tasks: [], blockers: '', next: '' });
  const before = (await history(uid, pid)).length;
  await archiveProject(uid, await project(uid, pid));
  await unlinkArchivedTasks(uid, pid);
  const t = await read(uid, 'tasks', tid);
  eq([t.projectId, t.progress, (await read(uid, 'projects', pid)).state], [null, 80, 'archived'], 'archived and unlinked');
  eq([(await all(uid, 'projectUpdates', pid)).length, (await history(uid, pid)).length], [1, before + 1], 'updates and history readable');
  await refused(postUpdate(uid, pid, { worked: 'More', tasks: [], blockers: '', next: '' }), 'archived is read only');
  return 3;
});

await test('D2', '"Delete everything": only the blank marker is left; other projects and tasks are identical', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  const other = await createProject(uid, { ...input, name: 'Other' });
  const keep = await createProjectTask(uid, other, { ...taskInput, progress: 0 });
  await admin((db) => setDoc(doc(db, 'users', uid, 'tasks', 'mine'), task()));
  for (let i = 0; i < 5; i++) await createProjectTask(uid, pid, { ...taskInput, title: `T${i}`, imageUrl: 'https://res.cloudinary.com/dedht2hi3/image/upload/v1/x.jpg', imagePublicId: `wedo/users/${uid}/task/i${i}`, progress: 0 });
  for (let i = 0; i < 3; i++) await postUpdate(uid, pid, { worked: `W${i}`, tasks: [], blockers: 'x', next: '' });
  const snapshot = async () => JSON.stringify([await all(uid, 'tasks', other), await read(uid, 'tasks', 'mine'), await all(uid, 'projectHistory', other), await read(uid, 'projects', other)]);
  const otherBefore = await snapshot();
  await startProjectDeletion(uid, await project(uid, pid));
  await finishProjectDeletion(uid, pid);
  const marker = await read(uid, 'projects', pid);
  eq([marker.state, marker.name, marker.description, marker.startAt, marker.dueAt], ['erased', '', '', null, null], 'blank marker');
  eq([(await all(uid, 'tasks', pid)).length, (await all(uid, 'projectUpdates', pid)).length, (await all(uid, 'projectHistory', pid)).length], [0, 0, 0], 'nothing left');
  eq(await snapshot(), otherBefore, 'other project and ordinary task identical');
  eq([0, 1, 2, 3, 4].every((i) => deletedImages.includes(`wedo/users/${uid}/task/i${i}`)), true, 'task images deleted');
  eq((await read(uid, 'tasks', keep)).projectId, other, 'other task still linked');
  return 5;
});

await test('D3', 'Deletion interrupted, then two devices finish it together', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  for (let i = 0; i < 30; i++) await createProjectTask(uid, pid, { ...taskInput, title: `T${i}`, progress: 0 });
  await startProjectDeletion(uid, await project(uid, pid));
  await admin(async (db) => { const s = await getDocs(query(collection(db, 'users', uid, 'tasks'), where('projectId', '==', pid))); const b = writeBatch(db); s.docs.slice(0, 10).forEach((d) => b.delete(d.ref)); await b.commit(); });
  await Promise.all([finishProjectDeletion(uid, pid), finishProjectDeletion(uid, pid)]);
  eq([(await read(uid, 'projects', pid)).state, (await all(uid, 'tasks', pid)).length, (await all(uid, 'projectHistory', pid)).length], ['erased', 0, 0], 'finished');
  await finishProjectDeletion(uid, pid); // running again is harmless
  return 3;
});

await test('D8', 'Permanently deleting an archived project keeps a leftover task', async () => {
  const uid = await user();
  const pid = await createProject(uid, input);
  const tid = await createProjectTask(uid, pid, { ...taskInput, progress: 0 });
  await setProjectTaskProgress(uid, await ptask(uid, tid), 45);
  await archiveProject(uid, await project(uid, pid)); // closed before the tasks were unlinked
  await startProjectDeletion(uid, { ...(await project(uid, pid)), state: 'archived' });
  await finishProjectDeletion(uid, pid);
  const t = await read(uid, 'tasks', tid);
  eq([t.projectId, t.progress, (await read(uid, 'projects', pid)).state], [null, 45, 'erased'], 'task kept');
  return 1;
});

const bad = results.filter((r) => !r).length;
console.log(`\n${results.length - bad} passed, ${bad} failed`);
await env.cleanup();
process.exit(bad ? 1 : 0);
