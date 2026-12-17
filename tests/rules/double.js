// Two writes to the same record inside one batch: can the pair hide a change that the history entry does not show?
const { F, makeEnv, test, summary, no, newId, D } = require('./lib');
const { doc, setDoc, writeBatch, serverTimestamp } = F;
(async () => {
  const env = await makeEnv(process.env.PID || 'demo-double');
  const go = (id, name, steps, entry) => test(id, name, async () => {
    const u = newId('u'); const at = (db, c, i) => doc(db, 'users', u, c, i);
    await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'users', u), D.profile()); await setDoc(at(db, 'projects', 'P'), D.project());
      await setDoc(at(db, 'tasks', 'T'), D.task({ projectId: 'P', progress: 40, historyId: 'seed' }));
      await setDoc(at(db, 'projectUpdates', 'U'), D.update('P')); });
    const db = env.authenticatedContext(u).firestore(); const b = writeBatch(db);
    for (const [c, i, d] of steps) d ? b.update(at(db, c, i), { ...d, historyId: 'h1' }) : b.delete(at(db, c, i));
    b.set(at(db, 'projectHistory', 'h1'), { projectId: 'P', itemType: 'task', itemId: 'T', title: 'Sample task', fields: [], from: null, to: null, ...entry, at: serverTimestamp() });
    await no(b.commit(), name);
  });
  const P = { itemType: 'project', itemId: 'P', title: 'Site' }; const T0 = serverTimestamp();
  await go('W1', 'Edit the title, then leave: the edit is not shown', [['tasks', 'T', { title: 'Changed' }], ['tasks', 'T', { projectId: null }]], { kind: 'removed', title: 'Changed' });
  await go('W2', 'Change progress, then leave', [['tasks', 'T', { progress: 90 }], ['tasks', 'T', { projectId: null }]], { kind: 'removed' });
  await go('W3', 'Leave, then edit as an ordinary task', [['tasks', 'T', { projectId: null }], ['tasks', 'T', { progress: 90 }]], { kind: 'removed' });
  await go('W4', 'Change progress, then complete: the numbers are not shown', [['tasks', 'T', { progress: 90 }], ['tasks', 'T', { completed: true, completedAt: 5 }]], { kind: 'completed', fields: ['progress', 'completed', 'completedAt'] });
  await go('W5', 'Change the project status, then archive', [['projects', 'P', { status: 'planning' }], ['projects', 'P', { state: 'archived', deletedAt: T0 }]], { ...P, kind: 'archived', fields: ['status', 'state', 'deletedAt'] });
  await go('W6', 'Rename, then delete the project', [['projects', 'P', { name: 'Other' }], ['projects', 'P', { state: 'deleting', deletedAt: T0, deleteTasks: true }]], { ...P, title: 'Other', kind: 'deleting', fields: ['name', 'state', 'deletedAt', 'deleteTasks'] });
  await go('W7', 'Live to deleting through archived, with the tasks setting swapped', [['projects', 'P', { state: 'archived', deletedAt: T0 }], ['projects', 'P', { state: 'deleting', deleteTasks: false }]], { ...P, kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] });
  await go('W8', 'Live to erased through deleting in one write', [['projects', 'P', { state: 'deleting', deletedAt: T0, deleteTasks: true }], ['projects', 'P', { state: 'erased', name: '', description: '', startAt: null, dueAt: null }]], { ...P, title: '', kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks', 'name', 'description', 'startAt', 'dueAt'] });
  const f = summary(); await env.cleanup(); process.exit(f ? 1 : 0);
})();
