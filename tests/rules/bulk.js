// The planned deletion order against the real rules: 200 per page, single deletes, 20 at a time, interrupted and resumed.
const { F, makeEnv, test, summary, yes, no, eq, newId, D, record } = require('./lib');
const { doc, collection, query, where, limit, getDocsFromServer, deleteDoc, updateDoc, setDoc, writeBatch, serverTimestamp, getDoc } = F;
(async () => {
  const env = await makeEnv('demo-bulk');
  const at = (db, u, c, i) => doc(db, 'users', u, c, i);
  const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
  const fill = (u, c, n, make) => admin(async (db) => { for (let i = 0; i < n; i += 400) { const b = writeBatch(db); for (let k = i; k < Math.min(n, i + 400); k++) b.set(at(db, u, c, `${c}${k}`), make(k)); await b.commit(); } });
  const left = async (u, c, pid) => { let n; await admin(async (db) => { n = (await F.getDocs(pid ? query(collection(db, 'users', u, c), where('projectId', '==', pid)) : collection(db, 'users', u, c))).size; }); return n; };
  /** Deletes page by page; stops after `stop` deletes to imitate the app being closed. */
  async function sweep(db, u, c, pid, stop = Infinity) {
    let done = 0;
    for (;;) {
      const s = await getDocsFromServer(query(collection(db, 'users', u, c), ...(pid ? [where('projectId', '==', pid)] : []), limit(200)));
      if (!s.size) return done;
      for (let i = 0; i < s.docs.length; i += 20) { const part = s.docs.slice(i, i + 20); await Promise.all(part.map((d) => deleteDoc(d.ref))); done += part.length; if (done >= stop) return done; }
    }
  }
  const user = async () => { const u = newId('u'); await admin(async (db) => { await setDoc(doc(db, 'users', u), D.profile()); await setDoc(at(db, u, 'projects', 'P'), D.project()); await setDoc(at(db, u, 'projects', 'Q'), D.project()); }); return u; };
  const db = (u) => env.authenticatedContext(u).firestore();
  await test('D3', 'Delete a project with 1,250 records, closed twice on the way, two devices finishing together', async () => {
    const u = await user(), d = db(u);
    await fill(u, 'projectUpdates', 420, () => D.update('P')); await fill(u, 'tasks', 230, () => D.task({ projectId: 'P', progress: 5, historyId: 'x' })); await fill(u, 'projectHistory', 600, () => D.entry('P'));
    await admin(async (a) => { await setDoc(at(a, u, 'tasks', 'mine'), D.task()); await setDoc(at(a, u, 'tasks', 'q'), D.task({ projectId: 'Q', historyId: 'x' })); await setDoc(at(a, u, 'projectHistory', 'qh'), D.entry('Q')); await setDoc(at(a, u, 'notes', 'n'), D.note()); });
    await yes(record(d, u, { projectId: 'P', itemType: 'project', itemId: 'P', title: 'Site', kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] }, (b, h) => b.update(at(d, u, 'projects', 'P'), { state: 'deleting', deletedAt: serverTimestamp(), deleteTasks: true, historyId: h })), 'start');
    await sweep(d, u, 'projectUpdates', 'P', 100);                       // closed
    await sweep(db(u), u, 'projectUpdates', 'P'); await sweep(db(u), u, 'tasks', 'P', 60); // closed again
    await Promise.all([db(u), db(u)].map(async (x) => { for (const c of ['projectUpdates', 'tasks', 'projectHistory']) await sweep(x, u, c, 'P'); }));
    await yes(updateDoc(at(d, u, 'projects', 'P'), { state: 'erased', name: '', description: '', startAt: null, dueAt: null }), 'erase');
    eq([await left(u, 'projectUpdates', 'P'), await left(u, 'tasks', 'P'), await left(u, 'projectHistory', 'P')], [0, 0, 0], 'P gone');
    eq([await left(u, 'tasks'), await left(u, 'projectHistory'), await left(u, 'notes')], [2, 1, 1], 'everything else kept');
    return 1250;
  });
  await test('A1', 'Delete an account with 1,300 records while a second device keeps saving', async () => {
    const u = await user(), d = db(u), other = db(u), b = await user();
    await admin((a) => setDoc(at(a, b, 'notes', 'n'), D.note()));
    await fill(u, 'projectUpdates', 300, () => D.update('P')); await fill(u, 'tasks', 300, (k) => D.task(k % 2 ? { projectId: 'P', historyId: 'x' } : {})); await fill(u, 'projectHistory', 400, () => D.entry('P')); await fill(u, 'notes', 100, () => D.note()); await fill(u, 'events', 100, () => D.event()); await fill(u, 'goals', 100, () => D.goal());
    let going = true, saved = 0, refused = 0;
    const noise = (async () => { while (going) { try { await setDoc(at(other, u, 'notes', newId('late')), D.note()); saved++; } catch { refused++; } } })();
    await new Promise((r) => setTimeout(r, 150));
    await yes(updateDoc(doc(d, 'users', u), { closingAt: serverTimestamp() }), 'lock');
    const cols = ['projectUpdates', 'tasks', 'projectHistory', 'events', 'goals', 'notes', 'feedback', 'projects'];
    for (const c of cols) await sweep(d, u, c, null, c === 'tasks' ? 100 : Infinity);   // interrupted during tasks
    for (const c of cols) await sweep(db(u), u, c);                                       // resumed
    const p = (await getDoc(doc(d, 'users', u))).data();
    await yes(setDoc(doc(d, 'users', u), { createdAt: p.createdAt, closingAt: p.closingAt, closedAt: serverTimestamp() }), 'close');
    await new Promise((r) => setTimeout(r, 200)); going = false; await noise;
    for (const c of cols) eq(await left(u, c), 0, c);
    eq([await left(b, 'notes'), await left(b, 'projects')], [1, 2], 'user B untouched');
    if (!saved || !refused) throw new Error('the second device did not overlap the lock');
    console.log(`     A1: second device saved ${saved} before the lock, ${refused} refused after it, 0 left behind`);
    return 1300;
  });
  const f = summary(); await env.cleanup(); process.exit(f ? 1 : 0);
})();
