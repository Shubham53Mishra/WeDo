// How close does each write come to the 1,000-expression limit? Adds padding to every rule until a valid write is refused.
const fs = require('fs'); const path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { F, newId, D, record } = require('./lib');
const { doc, setDoc, serverTimestamp, Timestamp } = F;
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
const tree = (a) => a.length === 1 ? a[0] : `(${tree(a.slice(0, a.length >> 1))} && ${tree(a.slice(a.length >> 1))})`;
const padded = (n) => src.replace("    function isAuthenticated()", `    function pad10() { return ${tree(Array(10).fill('true'))}; }\n    function pad() { return ${n ? tree(Array(n).fill('pad10()')) : 'true'}; }\n    function isAuthenticated()`)
  .replace(/allow (create|update|delete): if isOwner\(userId\) &&/g, 'allow $1: if pad() && isOwner(userId) &&');
const long = (n) => 'x'.repeat(n);
const IMG = (u) => ({ imageUrl: 'https://res.cloudinary.com/dedht2hi3/image/upload/v1/x.jpg', imagePublicId: `wedo/users/${u}/task/abc` });
const at = (db, u, c, i) => doc(db, 'users', u, c, i);
const proj = (o) => ({ projectId: 'P', itemType: 'project', itemId: 'P', title: 'Site', ...o });
const task = (o) => ({ projectId: 'P', itemType: 'task', itemId: 'T', title: 'Sample task', ...o });
const upd = (o) => ({ projectId: 'P', itemType: 'update', itemId: 'U', ...o });
const OPS = {
  'create project': (db, u) => record(db, u, { projectId: 'N', itemType: 'project', itemId: 'N', title: 'New', kind: 'created', to: 'active' }, (b, h) => b.set(at(db, u, 'projects', 'N'), D.project({ name: 'New', historyId: h }))),
  'edit every project field': (db, u) => record(db, u, proj({ title: long(100), kind: 'status', fields: ['name', 'description', 'status', 'startAt', 'dueAt', 'color', 'completedAt'], from: 'active', to: 'completed' }),
    (b, h) => b.update(at(db, u, 'projects', 'P'), { name: long(100), description: long(5000), status: 'completed', completedAt: 5, startAt: 7, dueAt: 9, color: 'red', historyId: h })),
  archive: (db, u) => record(db, u, proj({ kind: 'archived', fields: ['state', 'deletedAt'] }), (b, h) => b.update(at(db, u, 'projects', 'P'), { state: 'archived', deletedAt: serverTimestamp(), historyId: h })),
  'start deletion': (db, u) => record(db, u, proj({ kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] }), (b, h) => b.update(at(db, u, 'projects', 'P'), { state: 'deleting', deletedAt: serverTimestamp(), deleteTasks: true, historyId: h })),
  'add task': (db, u) => record(db, u, task({ itemId: 'T2', title: 'New task', kind: 'added' }), (b, h) => b.set(at(db, u, 'tasks', 'T2'), D.task({ ...IMG(u), title: 'New task', projectId: 'P', progress: 0, historyId: h }))),
  'edit every task field': (db, u) => record(db, u, task({ title: long(200), kind: 'completed', fields: ['title', 'description', 'priority', 'category', 'dueAt', 'hasTime', 'completed', 'completedAt', 'imageUrl', 'imagePublicId'] }),
    (b, h) => b.update(at(db, u, 'tasks', 'T'), { ...IMG(u), title: long(200), description: long(2000), priority: 'low', category: 'others', dueAt: 5, hasTime: false, completed: true, completedAt: 5, historyId: h })),
  'task progress': (db, u) => record(db, u, task({ kind: 'progress', fields: ['progress'], from: 40, to: 65 }), (b, h) => b.update(at(db, u, 'tasks', 'T'), { progress: 65, historyId: h })),
  'task joins': (db, u) => record(db, u, task({ itemId: 'O', title: 'Ordinary', kind: 'added' }), (b, h) => b.update(at(db, u, 'tasks', 'O'), { projectId: 'P', moveTo: null, historyId: h })),
  'task leaves': (db, u) => record(db, u, task({ kind: 'removed' }), (b, h) => b.update(at(db, u, 'tasks', 'T'), { projectId: null, moveTo: 'Q', historyId: h })),
  'delete task': (db, u) => record(db, u, task({ id: 'T_deleted', kind: 'deleted' }), (b) => b.delete(at(db, u, 'tasks', 'T'))),
  'post update, 20 tasks': (db, u) => record(db, u, upd({ itemId: 'U2', kind: 'added' }), (b, h) => b.set(at(db, u, 'projectUpdates', 'U2'), D.update('P', { worked: long(5000), blockers: long(2000), next: long(2000), tasks: Array(20).fill(long(200)), historyId: h }))),
  'edit update, 20 tasks': (db, u) => record(db, u, upd({ kind: 'edited', fields: ['worked', 'tasks', 'blockers', 'next'] }), (b, h) => b.update(at(db, u, 'projectUpdates', 'U'), { worked: long(5000), blockers: long(2000), next: long(2000), tasks: Array(20).fill(long(200)), historyId: h })),
  'delete update': (db, u) => record(db, u, upd({ id: 'U_deleted', kind: 'deleted' }), (b) => b.delete(at(db, u, 'projectUpdates', 'U'))),
  'ordinary task': (db, u) => setDoc(at(db, u, 'tasks', 'X'), D.task(IMG(u))),
};
(async () => {
  const last = {};
  for (let n = 0; n <= 90; n += 5) {
    const env = await initializeTestEnvironment({ projectId: `demo-pad${n}`, firestore: { host: '127.0.0.1', port: 8181, rules: padded(n) } });
    await Promise.all(Object.entries(OPS).map(async ([k, op]) => {
      const u = newId('u');
      await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); const b = F.writeBatch(db);
        b.set(doc(db, 'users', u), D.profile()); b.set(at(db, u, 'projects', 'P'), D.project()); b.set(at(db, u, 'projects', 'Q'), D.project());
        b.set(at(db, u, 'tasks', 'T'), D.task({ projectId: 'P', progress: 40, historyId: 'seed' })); b.set(at(db, u, 'tasks', 'O'), D.task({ title: 'Ordinary' })); b.set(at(db, u, 'projectUpdates', 'U'), D.update('P')); await b.commit(); });
      try { await op(env.authenticatedContext(u).firestore(), u); last[k] = n; } catch { if (n === 0) last[k] = 'REFUSED'; }
    }));
    await env.cleanup();
  }
  // pad(n) costs about 20n + a few expressions: n calls of 10 values joined by 9 "&&", plus the joins between them.
  for (const [k, n] of Object.entries(last)) console.log(k.padEnd(28), n === 'REFUSED' ? n : `room for ${n === 90 ? 'at least ' : ''}${n} padding blocks`);
  process.exit(0);
})().catch((e) => { console.log(e.message.slice(0, 500)); process.exit(1); });
