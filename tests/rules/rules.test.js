// Step 1: security rules tests (groups from Part 7 of PLAN.md). Local emulator only.
const path = require('path');
const { F, makeEnv, test, summary, yes, no, eq, newId, D, STATES, COLS, record } = require('./lib');
const { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, orderBy, collectionGroup, writeBatch, serverTimestamp, Timestamp, deleteField } = F;

(async () => {
  const env = await makeEnv(process.env.PID || 'demo-wedo');
  const old = await makeEnv((process.env.PID || 'demo-wedo') + '-old', path.join(__dirname, 'current.rules'));
  const as = (uid, e = env) => e.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const anon = () => env.unauthenticatedContext().firestore();
  const admin = async (fn, e = env) => {
    let out;
    await e.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); });
    return out;
  };
  const at = (db, uid, col, id) => doc(db, 'users', uid, col, id);
  const read = (uid, col, id) => admin(async (db) => (await getDoc(at(db, uid, col, id))).data());
  const count = (uid, col) => admin(async (db) => (await getDocs(collection(db, 'users', uid, col))).size);
  const seed = (uid, col, id, data) => admin((db) => setDoc(at(db, uid, col, id), data));

  /** A user with a profile, projects P and Q, a linked task T, an ordinary task O, an update U and a history entry H. */
  async function world(state = 'live') {
    const uid = newId('u');
    await admin(async (db) => {
      const b = writeBatch(db);
      b.set(doc(db, 'users', uid), D.profile({ email: `${uid}@example.com` }));
      b.set(at(db, uid, 'projects', 'P'), D.project(STATES[state]));
      b.set(at(db, uid, 'projects', 'Q'), D.project({ name: 'Other' }));
      b.set(at(db, uid, 'tasks', 'T'), D.task({ projectId: 'P', progress: 40, historyId: 'seed' }));
      b.set(at(db, uid, 'tasks', 'O'), D.task({ title: 'Ordinary' }));
      b.set(at(db, uid, 'projectUpdates', 'U'), D.update('P'));
      b.set(at(db, uid, 'projectHistory', 'H'), D.entry('P', { itemId: 'T' }));
      b.set(at(db, uid, 'events', 'E'), D.event());
      b.set(at(db, uid, 'goals', 'G'), D.goal());
      b.set(at(db, uid, 'devices', 'V'), D.device());
      b.set(at(db, uid, 'notes', 'N'), D.note());
      b.set(at(db, uid, 'feedback', 'B'), D.feedback());
      await b.commit();
    });
    return { uid, db: as(uid) };
  }
  const SAMPLE = {
    tasks: 'T', events: 'E', goals: 'G', notes: 'N', feedback: 'B', devices: 'V', projects: 'P', projectUpdates: 'U', projectHistory: 'H',
  };
  const EDIT = {
    tasks: { title: 'x' }, events: { title: 'x' }, goals: { title: 'x' }, notes: { content: 'x', updatedAt: Date.now() },
    feedback: { message: 'x' }, projects: { name: 'x' }, projectUpdates: { worked: 'x' }, projectHistory: { title: 'x' },
    devices: { hour: 9, updatedAt: Date.now() },
  };
  const fresh = {
    tasks: () => D.task(), events: () => D.event(), goals: () => D.goal(), notes: () => D.note(), feedback: () => D.feedback(),
    devices: () => D.device(),
    projects: () => D.project(), projectUpdates: () => D.update('P'), projectHistory: () => D.entry('P', { at: serverTimestamp() }),
  };

  // ---- Entry shapes, as the app will write them -------------------------------------------------
  const proj = (o) => ({ projectId: 'P', itemType: 'project', itemId: 'P', title: 'Site', ...o });
  const task = (o) => ({ projectId: 'P', itemType: 'task', itemId: 'T', title: 'Sample task', ...o });
  const upd = (o) => ({ projectId: 'P', itemType: 'update', itemId: 'U', ...o });

  /** Every recorded operation in Part 3, each as a function of (db, uid, tweak). */
  const OPS = {
    'project created': (db, u, t) => record(db, u, { projectId: 'N1', itemType: 'project', itemId: 'N1', title: 'New', kind: 'created', to: 'planning' },
      (b, h) => b.set(at(db, u, 'projects', 'N1'), D.project({ name: 'New', status: 'planning', historyId: h })), t),
    'project edited': (db, u, t) => record(db, u, proj({ kind: 'edited', fields: ['dueAt'] }),
      (b, h) => b.update(at(db, u, 'projects', 'P'), { dueAt: 3000, historyId: h }), t),
    'project renamed': (db, u, t) => record(db, u, proj({ kind: 'edited', title: 'Renamed', fields: ['name', 'description'] }),
      (b, h) => b.update(at(db, u, 'projects', 'P'), { name: 'Renamed', description: 'z', historyId: h }), t),
    'status changed': (db, u, t) => record(db, u, proj({ kind: 'status', fields: ['status', 'completedAt'], from: 'active', to: 'completed' }),
      (b, h) => b.update(at(db, u, 'projects', 'P'), { status: 'completed', completedAt: Date.now(), historyId: h }), t),
    archived: (db, u, t) => record(db, u, proj({ kind: 'archived', fields: ['state', 'deletedAt'] }),
      (b, h) => b.update(at(db, u, 'projects', 'P'), { state: 'archived', deletedAt: serverTimestamp(), historyId: h }), t),
    'deletion started': (db, u, t) => record(db, u, proj({ kind: 'deleting', fields: ['state', 'deletedAt', 'deleteTasks'] }),
      (b, h) => b.update(at(db, u, 'projects', 'P'), { state: 'deleting', deletedAt: serverTimestamp(), deleteTasks: true, historyId: h }), t),
    'task created in project': (db, u, t) => record(db, u, task({ itemId: 'T2', title: 'New task', kind: 'added' }),
      (b, h) => b.set(at(db, u, 'tasks', 'T2'), D.task({ title: 'New task', projectId: 'P', progress: 0, historyId: h })), t),
    'existing task joins': (db, u, t) => record(db, u, task({ itemId: 'O', title: 'Ordinary', kind: 'added' }),
      (b, h) => b.update(at(db, u, 'tasks', 'O'), { projectId: 'P', moveTo: null, historyId: h }), t),
    'task leaves': (db, u, t) => record(db, u, task({ kind: 'removed' }),
      (b, h) => b.update(at(db, u, 'tasks', 'T'), { projectId: null, moveTo: 'Q', historyId: h }), t),
    'task edited': (db, u, t) => record(db, u, task({ title: 'Better', kind: 'edited', fields: ['title', 'priority'] }),
      (b, h) => b.update(at(db, u, 'tasks', 'T'), { title: 'Better', priority: 'high', historyId: h }), t),
    'task progress': (db, u, t) => record(db, u, task({ kind: 'progress', fields: ['progress'], from: 40, to: 65 }),
      (b, h) => b.update(at(db, u, 'tasks', 'T'), { progress: 65, historyId: h }), t),
    'task completed': (db, u, t) => record(db, u, task({ kind: 'completed', fields: ['completed', 'completedAt'] }),
      (b, h) => b.update(at(db, u, 'tasks', 'T'), { completed: true, completedAt: Date.now(), historyId: h }), t),
    'task deleted': (db, u, t) => record(db, u, task({ id: 'T_deleted', kind: 'deleted' }), (b) => b.delete(at(db, u, 'tasks', 'T')), t),
    'update posted': (db, u, t) => record(db, u, upd({ itemId: 'U2', kind: 'added' }),
      (b, h) => b.set(at(db, u, 'projectUpdates', 'U2'), D.update('P', { historyId: h })), t),
    'update edited': (db, u, t) => record(db, u, upd({ kind: 'edited', fields: ['blockers'] }),
      (b, h) => b.update(at(db, u, 'projectUpdates', 'U'), { blockers: 'Waiting', historyId: h }), t),
    'update deleted': (db, u, t) => record(db, u, upd({ id: 'U_deleted', kind: 'deleted' }), (b) => b.delete(at(db, u, 'projectUpdates', 'U')), t),
  };

  // ======================================= Access ================================================
  const attack = async (db, uid, label) => {
    let n = 0;
    const each = async (p, what) => { await no(p, `${label}: ${what}`); n++; };
    await each(getDoc(doc(db, 'users', uid)), 'read profile');
    await each(updateDoc(doc(db, 'users', uid), { name: 'x' }), 'edit profile');
    await each(updateDoc(doc(db, 'users', uid), { closingAt: serverTimestamp() }), 'lock the account');
    await each(deleteDoc(doc(db, 'users', uid)), 'delete profile');
    for (const c of COLS) {
      await each(getDoc(at(db, uid, c, SAMPLE[c])), `read ${c}`);
      await each(getDocs(collection(db, 'users', uid, c)), `list ${c}`);
      await each(setDoc(at(db, uid, c, 'new'), fresh[c]()), `create ${c}`);
      await each(updateDoc(at(db, uid, c, SAMPLE[c]), EDIT[c]), `edit ${c}`);
      await each(deleteDoc(at(db, uid, c, SAMPLE[c])), `delete ${c}`);
    }
    for (const [name, op] of Object.entries(OPS)) await each(op(db, uid), name);
    return n;
  };
  await test('S1', 'Signed out: refused everywhere', async () => attack(anon(), (await world()).uid, 'signed out'));
  await test('S2', "User B on user A's data, in all four project states: refused", async () => {
    let n = 0;
    for (const s of Object.keys(STATES)) n += await attack(as(newId('b')), (await world(s)).uid, `B, ${s}`);
    return n;
  });
  await test('S3', 'Searches across all users: refused', async () => {
    const { uid } = await world();
    for (const c of COLS) {
      await no(getDocs(collectionGroup(as(uid), c)), `search ${c}`);
      await no(getDocs(query(collectionGroup(as(uid), c), where('projectId', '==', 'P'))), `filtered search ${c}`);
    }
    await no(getDocs(collection(as(uid), 'users')), 'list users');
    return 17;
  });
  await test('S4', "User B links a record to A's project: refused", async () => {
    const a = await world();
    await seed(a.uid, 'projects', 'OnlyA', D.project());
    const b = await world();
    const ops = (pid) => [
      () => record(b.db, b.uid, task({ projectId: pid, itemId: 'T9', kind: 'added' }),
        (x, h) => x.set(at(b.db, b.uid, 'tasks', 'T9'), D.task({ projectId: pid, historyId: h }))),
      () => record(b.db, b.uid, upd({ projectId: pid, itemId: 'U9', kind: 'added' }),
        (x, h) => x.set(at(b.db, b.uid, 'projectUpdates', 'U9'), D.update(pid, { historyId: h }))),
      () => setDoc(at(b.db, b.uid, 'projectHistory', newId('h')), D.entry(pid, { at: serverTimestamp() })),
    ];
    for (const p of ops('OnlyA')) await no(p(), "A's project id");
    await yes(ops('P')[0](), 'same write with own project');
  });
  await test('S5', 'Ids with slashes or dots: refused', async () => {
    const { uid, db } = await world();
    const add = (pid) => record(db, uid, task({ projectId: pid, itemId: 'T9', kind: 'added' }),
      (b, h) => b.set(at(db, uid, 'tasks', 'T9'), D.task({ projectId: pid, historyId: h })));
    for (const bad of ['../x', 'P/tasks/T', '.', '..', 'a.b', 'P ', '', 'x'.repeat(141), 5, ['P'], { a: 1 }]) await no(add(bad), `id ${JSON.stringify(bad)}`);
    await yes(add('P'), 'normal id');
    return 12;
  });
  await test('S6', 'The owner does every normal action: allowed', async () => {
    let n = 0;
    for (const [name, op] of Object.entries(OPS)) { const w = await world(); await yes(op(w.db, w.uid), name); n++; }
    const { uid, db } = await world();
    for (const c of COLS) {
      await yes(getDocs(query(collection(db, 'users', uid, c), where('projectId', '==', 'P'))), `list ${c}`);
      if (c !== 'feedback') await yes(getDoc(at(db, uid, c, SAMPLE[c])), `read ${c}`);
      n += 2;
    }
    return n;
  });

  // ======================================= Project states ========================================
  await test('P1', 'Archived project, updates and history can be read', async () => {
    const { uid, db } = await world('archived');
    for (const c of ['projects', 'projectUpdates', 'projectHistory']) {
      await yes(getDoc(at(db, uid, c, SAMPLE[c])), c);
      const s = await yes(getDocs(collection(db, 'users', uid, c)), `list ${c}`);
      if (!s.size) throw new Error(`${c} empty`);
    }
  });
  await test('P2', 'Linking to an archived, deleting, erased or missing project: refused', async () => {
    let n = 0;
    for (const s of ['archived', 'deleting', 'erased', 'missing', 'live']) {
      const { uid, db } = await world(s === 'missing' ? 'live' : s);
      if (s === 'missing') await admin((d) => deleteDoc(at(d, uid, 'projects', 'P')));
      for (const op of ['task created in project', 'existing task joins', 'update posted']) {
        await (s === 'live' ? yes : no)(OPS[op](db, uid), `${op}, ${s}`); n++;
      }
    }
    return n;
  });
  await test('P3', 'Editing a project that is not live, its tasks, updates or history: refused', async () => {
    let n = 0;
    for (const s of ['archived', 'deleting', 'erased']) {
      for (const op of ['project edited', 'project renamed', 'status changed', 'task edited', 'task progress', 'task completed', 'update edited']) {
        const { uid, db } = await world(s);
        await no(OPS[op](db, uid), `${op}, ${s}`); n++;
      }
      const { uid, db } = await world(s);
      await no(setDoc(at(db, uid, 'projectHistory', newId('h')), D.entry('P', { itemId: 'T', title: 'Sample task', at: serverTimestamp() })), `add history, ${s}`);
      await no(updateDoc(at(db, uid, 'projectHistory', 'H'), { title: 'x' }), `edit history, ${s}`); n += 2;
    }
    const { uid, db } = await world('archived');
    await no(deleteDoc(at(db, uid, 'projectUpdates', 'U')), 'delete an archived update');
    await no(OPS['update deleted'](db, uid), 'delete an archived update with an entry');
    await no(deleteDoc(at(db, uid, 'projectHistory', 'H')), 'delete archived history');
    return n + 3;
  });
  await test('P4', 'Only the listed state changes work', async () => {
    const ok = ['live>archived', 'live>deleting', 'archived>deleting', 'deleting>erased'];
    let n = 0;
    for (const a of Object.keys(STATES)) for (const b of Object.keys(STATES)) {
      if (a === b) continue;
      const { uid, db } = await world(a);
      const k = `${a}>${b}`;
      const to = { ...STATES[b] };
      if (b === 'live') Object.assign(to, { state: 'live', deletedAt: null, deleteTasks: null, name: 'Site' });
      if (b === 'archived' || (b === 'deleting' && a === 'live')) to.deletedAt = serverTimestamp(); else delete to.deletedAt;
      if (b === 'live') to.deletedAt = null;
      if (b === 'archived') to.deleteTasks = null;
      if (k === 'archived>deleting') to.deleteTasks = false;
      if (b === 'erased') delete to.deleteTasks;
      if (b === 'erased' && a !== 'deleting') { to.deleteTasks = true; to.deletedAt = serverTimestamp(); }
      const fields = k === 'archived>deleting' ? ['state', 'deleteTasks'] : b === 'deleting' ? ['state', 'deletedAt', 'deleteTasks'] : ['state', 'deletedAt'];
      const p = k === 'deleting>erased'
        ? updateDoc(at(db, uid, 'projects', 'P'), to)
        : record(db, uid, proj({ kind: ['archived', 'deleting'].includes(b) ? b : 'edited', title: to.name ?? 'Site', fields }),
          (x, h) => x.update(at(db, uid, 'projects', 'P'), { ...to, historyId: h }));
      await (ok.includes(k) ? yes : no)(p, k); n++;
    }
    return n;
  });

  // ======================================= Erased transition =====================================
  const blank = { state: 'erased', name: '', description: '', startAt: null, dueAt: null };
  const erase = (db, uid, o = {}) => updateDoc(at(db, uid, 'projects', 'P'), { ...blank, ...o });
  await test('E1', 'Deleting to erased with everything cleared: allowed', async () => {
    const { uid, db } = await world('deleting');
    await yes(erase(db, uid), 'erase');
    const p = await read(uid, 'projects', 'P');
    eq([p.state, p.name, p.description, p.startAt, p.dueAt], ['erased', '', '', null, null], 'marker');
  });
  await test('E2', 'Any field left uncleared: refused', async () => {
    const { uid, db } = await world('deleting');
    for (const [k, v] of Object.entries({ name: 'Site', description: 'About', startAt: 1000, dueAt: 2000 })) await no(erase(db, uid, { [k]: v }), `${k} left`);
    await no(updateDoc(at(db, uid, 'projects', 'P'), { state: 'erased' }), 'state only');
    await yes(erase(db, uid), 'control');
    return 6;
  });
  await test('E3', 'Changing anything else while erasing: refused', async () => {
    const { uid, db } = await world('deleting');
    for (const o of [{ status: 'planning' }, { color: 'red' }, { deletedAt: serverTimestamp() }, { deleteTasks: false }, { historyId: 'z' },
      { createdAt: 5 }, { extra: 1 }, { status: 'completed', completedAt: 5 }]) await no(erase(db, uid, o), JSON.stringify(Object.keys(o)));
    await yes(erase(db, uid), 'control');
    return 9;
  });
  await test('E4', 'Live or archived straight to erased: refused', async () => {
    for (const s of ['live', 'archived']) {
      const { uid, db } = await world(s);
      for (const deleteTasks of [true, false]) await no(erase(db, uid, { deleteTasks, deletedAt: serverTimestamp() }), s);
      const b = writeBatch(db); // both steps in one write
      b.update(at(db, uid, 'projects', 'P'), { state: 'deleting', deletedAt: serverTimestamp(), deleteTasks: true, historyId: 'zz' });
      b.update(at(db, uid, 'projects', 'P'), blank);
      await no(b.commit(), `${s}, both steps at once`);
    }
    return 6;
  });
  await test('E5', 'Signed out or user B erases: refused', async () => {
    const { uid } = await world('deleting');
    await no(erase(anon(), uid), 'signed out');
    await no(erase(as(newId('b')), uid), 'user B');
  });
  await test('E6', 'An erased marker can never change', async () => {
    const { uid, db } = await world('erased');
    for (const o of [{ name: 'x' }, { description: 'x' }, { dueAt: 5 }, { state: 'deleting' }, { state: 'live', deletedAt: null, deleteTasks: null, name: 'x' },
      { state: 'archived', deleteTasks: null, name: 'x' }, { color: 'x' }]) await no(updateDoc(at(db, uid, 'projects', 'P'), o), JSON.stringify(o));
    return 7;
  });
  await test('E7', 'The project record cannot be removed while the account is open', async () => {
    for (const s of Object.keys(STATES)) {
      const { uid, db } = await world(s);
      await no(deleteDoc(at(db, uid, 'projects', 'P')), s);
      await no(setDoc(at(db, uid, 'projects', 'P'), D.project({ createdAt: 5 })), `overwrite ${s}`);
    }
    return 8;
  });

  // ======================================= History ===============================================
  await test('H1', 'Every operation: allowed with its entry, refused without', async () => {
    let n = 0;
    for (const [name, op] of Object.entries(OPS)) {
      const w = await world();
      await no(op(w.db, w.uid, () => null), `${name} without entry`);
      await yes(op(w.db, w.uid), name); n += 2;
    }
    const w = await world('archived');
    const del = (t) => record(w.db, w.uid, proj({ kind: 'deleting', fields: ['state', 'deleteTasks'] }),
      (b, h) => b.update(at(w.db, w.uid, 'projects', 'P'), { state: 'deleting', deleteTasks: false, historyId: h }), t);
    await no(del(() => null), 'archived to deleting without entry');
    await yes(del(), 'archived to deleting');
    return n + 2;
  });
  await test('H2', 'An entry that does not match the change: refused', async () => {
    let n = 0;
    const lies = {
      'other project': (e) => ({ ...e, projectId: 'Q' }), 'other record': (e) => ({ ...e, itemId: e.itemId === 'O' ? 'T' : 'O' }),
      'other type': (e) => ({ ...e, itemType: e.itemType === 'task' ? 'update' : 'task' }), 'wrong title': (e) => ({ ...e, title: 'Lie' }),
      'missing field': (e) => ({ ...e, fields: e.fields.slice(1) }), 'extra field': (e) => ({ ...e, fields: [...e.fields, 'color'] }),
      'field twice': (e) => ({ ...e, fields: [...e.fields, ...e.fields.slice(0, 1)] }), 'lists historyId': (e) => ({ ...e, fields: [...e.fields, 'historyId'] }), 'wrong from': (e) => ({ ...e, from: 41 }),
      'wrong to': (e) => ({ ...e, to: 'planning2' }), 'own time': (e) => ({ ...e, at: Timestamp.fromMillis(5000) }),
      'extra key': (e) => ({ ...e, note: 'x' }), 'unknown kind': (e) => ({ ...e, kind: 'hacked' }),
    };
    const kinds = ['created', 'edited', 'status', 'archived', 'deleting', 'added', 'progress', 'completed', 'reopened', 'removed', 'deleted'];
    for (const [name, op] of Object.entries(OPS)) {
      const w = await world();
      for (const [lie, f] of Object.entries(lies)) {
        let same = false;
        const t = (e) => { const x = f(e); same = ['missing field', 'field twice'].includes(lie) && !e.fields.length; return x; };
        const p = op(w.db, w.uid, t);
        if (same) { await p.catch(() => {}); Object.assign(w, await world()); continue; }
        await no(p, `${name}: ${lie}`); n++;
      }
      let real;
      const w2 = await world();
      for (const k of kinds) {
        const p = op(w2.db, w2.uid, (e) => { real = e.kind; return k === e.kind ? null : { ...e, kind: k }; });
        await no(p, `${name}: kind ${k} instead of ${real}`); n++;
      }
    }
    const w = await world();
    for (const e of [D.entry('P', { itemId: 'T', title: 'Sample task' }), proj({ kind: 'edited', fields: ['name'], from: null, to: null }),
      task({ kind: 'progress', fields: ['progress'], from: 40, to: 90 }), task({ kind: 'deleted', fields: [], from: null, to: null })]) {
      await no(setDoc(at(w.db, w.uid, 'projectHistory', newId('h')), { fields: [], from: null, to: null, ...e, at: serverTimestamp() }), `invented entry ${e.kind}`); n++;
    }
    return n;
  });
  await test('H3', 'Entries cannot be reused, edited, deleted or back-dated', async () => {
    const { uid, db } = await world();
    await no(updateDoc(at(db, uid, 'tasks', 'T'), { progress: 50, historyId: 'H' }), 'point at an old entry');
    await no(record(db, uid, task({ id: 'H', kind: 'progress', fields: ['progress'], from: 40, to: 50 }),
      (b) => b.update(at(db, uid, 'tasks', 'T'), { progress: 50, historyId: 'H' })), 'overwrite an old entry');
    for (const s of ['live', 'archived']) {
      const w = await world(s);
      await no(updateDoc(at(w.db, w.uid, 'projectHistory', 'H'), { title: 'x' }), `edit, ${s}`);
      await no(setDoc(at(w.db, w.uid, 'projectHistory', 'H'), D.entry('P')), `replace, ${s}`);
      await no(deleteDoc(at(w.db, w.uid, 'projectHistory', 'H')), `delete, ${s}`);
    }
    return 8;
  });
  await test('H4', 'Hiding another change while linking or unlinking: refused', async () => {
    const { uid, db } = await world();
    for (const extra of [{ title: 'Sneaky' }, { progress: 90 }, { completed: true, completedAt: 5 }, { dueAt: 5 }]) {
      await no(record(db, uid, task({ itemId: 'O', title: extra.title ?? 'Ordinary', kind: 'added' }),
        (b, h) => b.update(at(db, uid, 'tasks', 'O'), { projectId: 'P', historyId: h, ...extra })), `join with ${Object.keys(extra)}`);
      await no(record(db, uid, task({ title: extra.title ?? 'Sample task', kind: 'removed' }),
        (b, h) => b.update(at(db, uid, 'tasks', 'T'), { projectId: null, historyId: h, ...extra })), `leave with ${Object.keys(extra)}`);
    }
    return 8;
  });
  await test('H5', 'Quiet changes hidden behind a state change in one write: refused', async () => {
    let n = 0;
    for (const [state, extra, fields] of [['archived', {}, ['state', 'deletedAt']], ['deleting', { deleteTasks: true }, ['state', 'deletedAt', 'deleteTasks']]]) {
      const tricks = {
        'delete task': (b, d, u) => b.delete(at(d, u, 'tasks', 'T')),
        'unlink task': (b, d, u) => b.update(at(d, u, 'tasks', 'T'), { projectId: null }),
        'edit task': (b, d, u) => b.update(at(d, u, 'tasks', 'T'), { title: 'x' }),
        'delete update': (b, d, u) => b.delete(at(d, u, 'projectUpdates', 'U')),
        'edit update': (b, d, u) => b.update(at(d, u, 'projectUpdates', 'U'), { worked: 'x' }),
        'delete history': (b, d, u) => b.delete(at(d, u, 'projectHistory', 'H')),
        none: () => {},
      };
      for (const [name, trick] of Object.entries(tricks)) {
        const w = await world();
        const p = record(w.db, w.uid, proj({ kind: state, fields }), (b, h) => {
          b.update(at(w.db, w.uid, 'projects', 'P'), { state, deletedAt: serverTimestamp(), ...extra, historyId: h });
          trick(b, w.db, w.uid);
        });
        await (name === 'none' ? yes : no)(p, `${state} + ${name}`); n++;
      }
    }
    return n;
  });
  // Added after the protection checks showed these two gaps.
  /** One write: a project change and a task/update change, each with its own entry (or a shared one). */
  const pair = (w, state, item, share = false) => {
    const { db: d, uid: u } = w; const col = collection(d, 'users', u, 'projectHistory');
    const b = writeBatch(d); const ph = doc(col);
    if (state) {
      const deleting = state === 'deleting';
      b.update(at(d, u, 'projects', 'P'), { state, deletedAt: serverTimestamp(), ...(deleting ? { deleteTasks: true } : {}), historyId: ph.id });
      b.set(ph, { fields: [], from: null, to: null, ...proj({ kind: state, fields: deleting ? ['state', 'deletedAt', 'deleteTasks'] : ['state', 'deletedAt'] }), at: serverTimestamp() });
    } else {
      b.update(at(d, u, 'projects', 'P'), { dueAt: 3000, historyId: ph.id });
      if (!share) b.set(ph, { fields: [], from: null, to: null, ...proj({ kind: 'edited', fields: ['dueAt'] }), at: serverTimestamp() });
    }
    const ih = share ? ph : doc(col);
    const { id, ...e } = item(b, d, u, ih.id);
    b.set(id ? doc(col, id) : ih, { title: '', fields: [], from: null, to: null, ...e, at: serverTimestamp() });
    return b.commit();
  };
  const ITEM = {
    'task added': (b, d, u, h) => { b.set(at(d, u, 'tasks', 'T2'), D.task({ title: 'New task', projectId: 'P', progress: 0, historyId: h })); return task({ itemId: 'T2', title: 'New task', kind: 'added' }); },
    'task joins': (b, d, u, h) => { b.update(at(d, u, 'tasks', 'O'), { projectId: 'P', historyId: h }); return task({ itemId: 'O', title: 'Ordinary', kind: 'added' }); },
    'task progress': (b, d, u, h) => { b.update(at(d, u, 'tasks', 'T'), { progress: 65, historyId: h }); return task({ kind: 'progress', fields: ['progress'], from: 40, to: 65 }); },
    'update posted': (b, d, u, h) => { b.set(at(d, u, 'projectUpdates', 'U2'), D.update('P', { historyId: h })); return upd({ itemId: 'U2', kind: 'added' }); },
    'update edited': (b, d, u, h) => { b.update(at(d, u, 'projectUpdates', 'U'), { blockers: 'x', historyId: h }); return upd({ kind: 'edited', fields: ['blockers'] }); },
    'update deleted': (b, d, u) => { b.delete(at(d, u, 'projectUpdates', 'U')); return upd({ id: 'U_deleted', kind: 'deleted' }); },
  };
  await test('H5b', 'Recorded task or update changes in the same write that archives or deletes the project: refused', async () => {
    let n = 0;
    for (const [name, item] of Object.entries(ITEM)) {
      await yes(pair(await world(), null, item), `project edited + ${name} (both recorded)`); n++;
      for (const s of ['archived', 'deleting']) { await no(pair(await world(), s, item), `${s} + ${name}`); n++; }
    }
    return n;
  });
  await test('H9', 'One history entry used for two changes: refused', async () => {
    let n = 0;
    const second = {
      'second task': (b, d, u, h) => b.update(at(d, u, 'tasks', 'T3'), { progress: 10, historyId: h }),
      'an update': (b, d, u, h) => b.update(at(d, u, 'projectUpdates', 'U'), { blockers: 'x', historyId: h }),
      'a new task': (b, d, u, h) => b.set(at(d, u, 'tasks', 'T2'), D.task({ projectId: 'P', progress: 0, historyId: h })),
      'the project': (b, d, u, h) => b.update(at(d, u, 'projects', 'P'), { dueAt: 3000, historyId: h }),
    };
    for (const [name, extra] of Object.entries(second)) {
      const w = await world(); await seed(w.uid, 'tasks', 'T3', D.task({ title: 'Third', projectId: 'P', progress: 0, historyId: 'seed' }));
      await no(record(w.db, w.uid, task({ kind: 'progress', fields: ['progress'], from: 40, to: 65 }), (b, h) => {
        b.update(at(w.db, w.uid, 'tasks', 'T'), { progress: 65, historyId: h }); extra(b, w.db, w.uid, h);
      }), `task entry shared with ${name}`); n++;
    }
    await no(pair(await world(), null, ITEM['task progress'], true), 'project change uses the task entry'); n++;
    return n;
  });
  await test('H10', 'A "deleted" entry while the task or update still exists: refused', async () => {
    let n = 0;
    const del = { task: task({ id: 'T_deleted', kind: 'deleted' }), update: upd({ id: 'U_deleted', kind: 'deleted' }) };
    const ref = { task: ['tasks', 'T'], update: ['projectUpdates', 'U'] };
    for (const type of ['task', 'update']) {
      const w = await world();
      await no(record(w.db, w.uid, del[type], () => {}), `${type}: entry alone`); n++;
      await no(record(w.db, w.uid, del[type], (b) => b.update(at(w.db, w.uid, ...ref[type]), type === 'task' ? { priority: 'low' } : { blockers: 'x' })), `${type}: entry with an edit`); n++;
      await yes(record(w.db, w.uid, del[type], (b) => b.delete(at(w.db, w.uid, ...ref[type]))), `${type}: real deletion`); n++;
    }
    return n;
  });
  await test('H6', 'Two devices change the same progress: the outdated one is refused and half-saves nothing', async () => {
    const { uid } = await world();
    const go = (to) => {
      const db = as(uid);
      return record(db, uid, task({ kind: 'progress', fields: ['progress'], from: 40, to }),
        (b, h) => b.update(at(db, uid, 'tasks', 'T'), { progress: to, historyId: h }));
    };
    await yes(go(60), 'first'); await no(go(70), 'outdated');
    eq([(await read(uid, 'tasks', 'T')).progress, await count(uid, 'projectHistory')], [60, 2], 'state');
    // Twelve at the same instant: exactly one may win.
    const w = await world();
    const r = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => {
      const db = as(w.uid);
      return record(db, w.uid, task({ kind: 'progress', fields: ['progress'], from: 40, to: 50 + i }),
        (b, h) => b.update(at(db, w.uid, 'tasks', 'T'), { progress: 50 + i, historyId: h }));
    }));
    const won = r.filter((x) => x.status === 'fulfilled').length;
    const t = await read(w.uid, 'tasks', 'T');
    const h = await read(w.uid, 'projectHistory', t.historyId);
    eq([won, await count(w.uid, 'projectHistory'), h.to === t.progress], [1, 2, true], 'simultaneous');
  });
  await test('H7', 'Complete at 60%, then reopen: the saved number is kept', async () => {
    const { uid, db } = await world();
    const T = at(db, uid, 'tasks', 'T');
    await yes(record(db, uid, task({ kind: 'progress', fields: ['progress'], from: 40, to: 60 }), (b, h) => b.update(T, { progress: 60, historyId: h })), 'progress');
    await yes(OPS['task completed'](db, uid), 'complete');
    eq((await read(uid, 'tasks', 'T')).progress, 60, 'while complete');
    await yes(record(db, uid, task({ kind: 'reopened', fields: ['completed', 'completedAt'] }), (b, h) => b.update(T, { completed: false, completedAt: null, historyId: h })), 'reopen');
    eq([(await read(uid, 'tasks', 'T')).progress, await count(uid, 'projectHistory')], [60, 4], 'after reopening');
  });
  await test('H8', 'The documented exceptions work without an entry, only in their own situation', async () => {
    let w = await world('deleting');
    for (const c of ['projectUpdates', 'tasks', 'projectHistory']) await yes(deleteDoc(at(w.db, w.uid, c, SAMPLE[c])), `cleanup ${c}`);
    w = await world('erased');
    for (const c of ['projectUpdates', 'tasks', 'projectHistory']) await yes(deleteDoc(at(w.db, w.uid, c, SAMPLE[c])), `late cleanup ${c}`);
    w = await world('archived');
    await yes(updateDoc(at(w.db, w.uid, 'tasks', 'T'), { projectId: null }), 'unlink from archived');
    await seed(w.uid, 'tasks', 'M', D.task({ projectId: null, moveTo: 'Q' }));
    await yes(updateDoc(at(w.db, w.uid, 'tasks', 'M'), { moveTo: null }), 'give up a move');
    w = await world('live');
    for (const c of ['projectUpdates', 'tasks', 'projectHistory']) await no(deleteDoc(at(w.db, w.uid, c, SAMPLE[c])), `live ${c}`);
    await no(updateDoc(at(w.db, w.uid, 'tasks', 'T'), { projectId: null }), 'unlink from live');
    return 12;
  });

  // ======================================= Moving a task =========================================
  const leave = (db, uid, o = {}) => record(db, uid, task({ kind: 'removed' }),
    (b, h) => b.update(at(db, uid, 'tasks', 'T'), { projectId: null, moveTo: 'Q', historyId: h, ...o }));
  const join = (db, uid, title = 'Sample task') => record(db, uid, task({ projectId: 'Q', kind: 'added', title }),
    (b, h) => b.update(at(db, uid, 'tasks', 'T'), { projectId: 'Q', moveTo: null, historyId: h }));
  const setState = (uid, pid, s) => admin((d) => updateDoc(at(d, uid, 'projects', pid), STATES[s]));
  await test('M1', 'Two-step move: one entry in each project, everything else unchanged', async () => {
    const { uid, db } = await world();
    const before = await read(uid, 'tasks', 'T');
    await yes(leave(db, uid), 'leave'); await yes(join(db, uid), 'join');
    const after = await read(uid, 'tasks', 'T');
    const strip = ({ projectId, historyId, moveTo, ...r }) => Object.entries(r).sort();
    eq(strip(after), strip(before), 'other fields');
    eq([after.projectId, after.moveTo], ['Q', null], 'link');
    const hist = await admin(async (d) => (await getDocs(collection(d, 'users', uid, 'projectHistory'))).docs.map((x) => x.data()));
    eq(hist.filter((x) => x.kind === 'removed').map((x) => x.projectId).concat(hist.filter((x) => x.projectId === 'Q').map((x) => x.kind)), ['P', 'added'], 'entries');
  });
  await test('M2', 'Straight from one project to another in one write: refused', async () => {
    const { uid, db } = await world();
    await no(join(db, uid), 'one entry');
    const b = writeBatch(db);
    const base = { title: 'Sample task', itemType: 'task', itemId: 'T', fields: [], from: null, to: null, at: serverTimestamp() };
    b.update(at(db, uid, 'tasks', 'T'), { projectId: 'Q', historyId: 'h1' });
    b.set(at(db, uid, 'projectHistory', 'h1'), { ...base, projectId: 'Q', kind: 'added' });
    b.set(at(db, uid, 'projectHistory', 'h1_out'), { ...base, projectId: 'P', kind: 'removed' });
    await no(b.commit(), 'two entries');
    eq((await read(uid, 'tasks', 'T')).projectId, 'P', 'still in P');
  });
  await test('M4', 'Between the steps the first project is archived, deleting or erased: the task still joins', async () => {
    for (const s of ['archived', 'deleting', 'erased']) {
      const { uid, db } = await world();
      await yes(leave(db, uid), 'leave'); await setState(uid, 'P', s); await yes(join(db, uid), `join, ${s}`);
    }
    return 3;
  });
  await test('M5', 'Between the steps the second project is not live: refused, and the task stays ordinary', async () => {
    for (const s of ['archived', 'deleting', 'erased']) {
      const { uid, db } = await world();
      await yes(leave(db, uid), 'leave'); await setState(uid, 'Q', s); await no(join(db, uid), `join, ${s}`);
      await yes(updateDoc(at(db, uid, 'tasks', 'T'), { moveTo: null }), 'give up');
      const t = await read(uid, 'tasks', 'T');
      eq([t.projectId, t.moveTo, t.progress], [null, null, 40], s);
      await yes(updateDoc(at(db, uid, 'tasks', 'T'), { title: 'Still mine' }), 'ordinary edit');
    }
    return 3;
  });
  await test('M6', 'The first project is archived before step 1: the task leaves and joins', async () => {
    const { uid, db } = await world('archived');
    await yes(updateDoc(at(db, uid, 'tasks', 'T'), { projectId: null, moveTo: 'Q' }), 'leave without entry');
    await yes(join(db, uid), 'join');
  });
  await test('M7', 'Deletion starts at the same moment as step 1: never half-linked (20 races)', async () => {
    const seen = {};
    for (let i = 0; i < 20; i++) {
      const { uid } = await world();
      const [d1, d2] = [as(uid), as(uid)];
      await getDoc(doc(d1, 'users', uid)); await getDoc(doc(d2, 'users', uid));
      const r = await Promise.allSettled(i % 2 ? [leave(d1, uid), OPS['deletion started'](d2, uid)] : [OPS['deletion started'](d2, uid), leave(d1, uid)].reverse());
      const t = await read(uid, 'tasks', 'T');
      const left = r[0].status === 'fulfilled';
      eq(t.projectId, left ? null : 'P', 'link matches the result');
      eq((await read(uid, 'projects', 'P')).state, r[1].status === 'fulfilled' ? 'deleting' : 'live', 'state matches');
      const k = `${left ? 'left' : 'stayed'}/${r[1].status === 'fulfilled' ? 'deleting' : 'live'}`; seen[k] = (seen[k] || 0) + 1;
    }
    console.log(`     M7: ${JSON.stringify(seen)}`);
    return 20;
  });
  await test('M8', 'The task is ticked or edited between the steps: the change is kept', async () => {
    const { uid, db } = await world();
    await yes(leave(db, uid), 'leave');
    await yes(updateDoc(at(db, uid, 'tasks', 'T'), { completed: true, completedAt: 9, title: 'Edited' }), 'ordinary save, as in Calendar');
    await yes(join(db, uid, 'Edited'), 'join');
    const t = await read(uid, 'tasks', 'T');
    eq([t.completed, t.title, t.projectId], [true, 'Edited', 'Q'], 'kept');
  });

  // ======================================= Fields ================================================
  const addProject = (db, uid, o) => record(db, uid, { projectId: 'N', itemType: 'project', itemId: 'N', title: o.name ?? 'Site', kind: 'created', to: o.status ?? 'active' },
    (b, h) => { const d = { ...D.project({ historyId: h }), ...o }; for (const k of Object.keys(d)) if (d[k] === undefined) delete d[k]; b.set(at(db, uid, 'projects', 'N'), d); });
  await test('F1', 'Progress must be a whole number from 0 to 100', async () => {
    const { uid, db } = await world();
    const set = (v) => record(db, uid, task({ kind: 'progress', fields: ['progress'], from: 40, to: v }),
      (b, h) => b.update(at(db, uid, 'tasks', 'T'), { progress: v, historyId: h }));
    for (const v of [-1, 101, 50.5, '50', null, true, NaN, Infinity, [50]]) await no(set(v), `progress ${v}`);
    for (const v of [-1, 101, 50.5, '50']) await no(setDoc(at(db, uid, 'tasks', newId('t')), D.task({ progress: v })), `new ordinary task ${v}`);
    for (const v of [0, 100]) { const w = await world(); await yes(record(w.db, w.uid, task({ kind: 'progress', fields: ['progress'], from: 40, to: v }), (b, h) => b.update(at(w.db, w.uid, 'tasks', 'T'), { progress: v, historyId: h })), `progress ${v}`); }
    return 15;
  });
  await test('F2', 'Bad project, update and task fields: refused on create', async () => {
    const { uid, db } = await world();
    let n = 0;
    const bad = [{ status: 'done' }, { status: 5 }, { name: '' }, { name: 'x'.repeat(101) }, { name: 5 }, { description: 'x'.repeat(5001) }, { startAt: 3000 },
      { startAt: -5 }, { dueAt: 'soon' }, { color: '' }, { color: 'x'.repeat(21) }, { createdAt: 5 }, { createdAt: Date.now() + 9e6 }, { completedAt: 5 },
      { status: 'completed' }, { state: 'archived' }, { deletedAt: Timestamp.now() }, { deleteTasks: true }, { historyId: 'a/b' }, { extra: 1 }];
    for (const o of bad) { await no(addProject(db, uid, o), JSON.stringify(o).slice(0, 60)); n++; }
    for (const k of Object.keys(D.project())) { await no(addProject(db, uid, { [k]: undefined }), `missing ${k}`); n++; }
    await yes(addProject(db, uid, { startAt: null, dueAt: null }), 'no dates'); n++;
    const post = (o) => { const w = { ...D.update('P'), ...o }; const id = newId('u'); return record(db, uid, upd({ itemId: id, kind: 'added' }), (b, h) => b.set(at(db, uid, 'projectUpdates', id), { ...w, historyId: h })); };
    for (const o of [{ worked: '' }, { worked: 'x'.repeat(5001) }, { blockers: 'x'.repeat(2001) }, { next: 5 }, { tasks: 'a' }, { tasks: [5] }, { tasks: [{ a: 1 }] }, { tasks: ['x'.repeat(4001)] }, { tasks: Array(20).fill('x'.repeat(201)) }, ...[4, 5, 9, 14, 19].map((i) => ({ tasks: Array.from({ length: 20 }, (_, k) => (k === i ? 7 : 'a')) })), { tasks: Array(21).fill('a') }, { createdAt: 5 }, { extra: 1 }]) { await no(post(o), JSON.stringify(o).slice(0, 50)); n++; }
    for (const k of [0, 1, 4, 5, 6, 11, 16, 19, 20]) { await yes(post({ tasks: Array(k).fill('x'.repeat(200)), worked: 'x'.repeat(5000), blockers: 'x'.repeat(2000), next: 'x'.repeat(2000) }), `${k} tasks, longest texts`); n++; }
    return n;
  });
  await test('F2b', 'The same bad fields are refused on edit, and creation time never changes', async () => {
    const { uid, db } = await world();
    const edit = (o) => record(db, uid, proj({ kind: 'status' in o ? 'status' : 'edited', title: o.name ?? 'Site', fields: Object.keys(o), from: 'status' in o ? 'active' : null, to: o.status ?? null }),
      (b, h) => b.update(at(db, uid, 'projects', 'P'), { ...o, historyId: h }));
    for (const o of [{ status: 'done' }, { name: '' }, { name: 'x'.repeat(101) }, { startAt: 3000 }, { createdAt: Date.now() + 1 }, { extra: 1 }, { deleteTasks: false }, { status: 'completed' }, { color: 5 }]) await no(edit(o), JSON.stringify(o).slice(0, 50));
    const te = (o) => record(db, uid, task({ kind: 'edited', title: o.title ?? 'Sample task', fields: Object.keys(o) }), (b, h) => b.update(at(db, uid, 'tasks', 'T'), { ...o, historyId: h }));
    for (const o of [{ createdAt: 5 }, { priority: 'x' }, { title: '' }, { moveTo: 'Q' }, { extra: 1 }]) await no(te(o), JSON.stringify(o));
    await no(record(db, uid, upd({ kind: 'edited', fields: ['projectId'] }), (b, h) => b.update(at(db, uid, 'projectUpdates', 'U'), { projectId: 'Q', historyId: h })), 'move an update');
    await yes(edit({ color: 'red' }), 'good edit');
    return 16;
  });
  await test('F3', 'Completion and progress in one save: refused', async () => {
    const { uid, db } = await world();
    await no(record(db, uid, task({ kind: 'completed', fields: ['completed', 'completedAt', 'progress'] }),
      (b, h) => b.update(at(db, uid, 'tasks', 'T'), { completed: true, completedAt: 5, progress: 100, historyId: h })), 'both');
    await yes(OPS['task completed'](db, uid), 'completion alone');
  });

  // ======================================= Bypassing cleanup =====================================
  await test('V1', 'KNOWN LIMIT: the owner can mark a deleting project erased with records left; nobody can add to it and it can be cleaned later', async () => {
    const { uid, db } = await world('deleting');
    await yes(erase(db, uid), 'early erase (rules cannot see this)');
    await no(OPS['task created in project'](db, uid), 'add afterwards');
    await no(deleteDoc(at(db, uid, 'projects', 'P')), 'remove the marker');
    await no(getDoc(at(as(newId('b')), uid, 'tasks', 'T')), 'leftover seen by B');
    for (const c of ['projectUpdates', 'tasks', 'projectHistory']) await yes(deleteDoc(at(db, uid, c, SAMPLE[c])), `clean ${c} later`);
  });
  await test('V2', 'Adding history through a side door to a deleting or erased project: refused', async () => {
    for (const s of ['deleting', 'erased']) {
      const { uid, db } = await world(s);
      for (const op of ['task created in project', 'existing task joins', 'update posted', 'task deleted', 'update deleted', 'task leaves']) await no(OPS[op](db, uid), `${op}, ${s}`);
    }
    return 12;
  });
  await test('V4', 'False closing or closed times on the profile: refused', async () => {
    const { uid, db } = await world();
    const me = doc(db, 'users', uid);
    for (const v of [Timestamp.fromMillis(5), 5, 'now', true, Timestamp.fromMillis(Date.now() + 1e7)]) await no(updateDoc(me, { closingAt: v }), `closingAt ${v}`);
    await no(updateDoc(me, { closedAt: serverTimestamp() }), 'closedAt alone');
    await no(setDoc(me, { createdAt: 1, closingAt: serverTimestamp(), closedAt: serverTimestamp() }), 'close in one step');
    await no(updateDoc(me, { closingAt: serverTimestamp(), name: 'x' }), 'lock and rename');
    return 8;
  });

  // ======================================= Account lock ==========================================
  const lock = (db, uid) => updateDoc(doc(db, 'users', uid), { closingAt: serverTimestamp() });
  const close = async (db, uid) => { const p = (await getDoc(doc(db, 'users', uid))).data(); return setDoc(doc(db, 'users', uid), { createdAt: p.createdAt, closingAt: p.closingAt, closedAt: serverTimestamp() }); };
  const lockedOut = async (db, uid, label) => {
    let n = 0;
    for (const c of COLS) {
      await no(setDoc(at(db, uid, c, newId('n')), fresh[c]()), `${label}: create ${c}`);
      await no(updateDoc(at(db, uid, c, SAMPLE[c]), EDIT[c]), `${label}: edit ${c}`); n += 2;
    }
    for (const [name, op] of Object.entries(OPS)) { await no(op(db, uid), `${label}: ${name}`); n++; }
    await no(updateDoc(doc(db, 'users', uid), { name: 'x' }), `${label}: edit profile`);
    await no(updateDoc(doc(db, 'users', uid), { theme: 'dark' }), `${label}: theme`);
    return n + 2;
  };
  await test('C1', 'After the lock, another device cannot create or edit anything', async () => {
    const { uid, db } = await world();
    const other = as(uid);
    await yes(setDoc(at(other, uid, 'notes', 'before'), D.note()), 'before the lock');
    await yes(lock(db, uid), 'lock');
    return lockedOut(other, uid, 'closing');
  });
  await test('C2', 'After the account is closed, a sign-in that still works cannot save', async () => {
    const { uid, db } = await world();
    await yes(lock(db, uid), 'lock'); await yes(close(db, uid), 'close');
    eq(Object.keys(await admin(async (d) => (await getDoc(doc(d, 'users', uid))).data())).sort(), ['closedAt', 'closingAt', 'createdAt'], 'marker fields');
    return lockedOut(as(uid), uid, 'closed');
  });
  await test('C3', 'A save queued offline before the lock and sent after it: refused', async () => {
    const { uid, db } = await world();
    const phone2 = as(uid);
    await getDoc(doc(phone2, 'users', uid));
    await F.disableNetwork(phone2);
    const queued = [setDoc(at(phone2, uid, 'notes', 'late'), D.note()), setDoc(at(phone2, uid, 'tasks', 'late'), D.task()), OPS['update posted'](phone2, uid)];
    queued.forEach((p) => p.catch(() => {}));
    await yes(lock(db, uid), 'lock');
    await F.enableNetwork(phone2);
    for (const p of queued) await no(p, 'queued save');
    eq([await read(uid, 'notes', 'late'), await read(uid, 'tasks', 'late')], [undefined, undefined], 'nothing saved');
  });
  await test('C4', 'Saves at the same instant as the lock: refused, or visible to a later check (10 races of 30)', async () => {
    let inside = 0, refused = 0;
    for (let i = 0; i < 10; i++) {
      const { uid, db } = await world();
      const phone2 = as(uid);
      const n0 = await count(uid, 'notes');
      await getDoc(doc(db, 'users', uid)); await getDoc(doc(phone2, 'users', uid)); // both connected
      const wait = (ms) => new Promise((go) => setTimeout(go, ms));
      const saves = Array.from({ length: 30 }, async (_, k) => { await wait(k * 2); return setDoc(at(phone2, uid, 'notes', newId('n')), D.note()); });
      const r = await Promise.allSettled([...saves, wait(5 + i * 4).then(() => lock(db, uid))]);
      const ok = r.slice(0, 30).filter((x) => x.status === 'fulfilled').length;
      inside += ok; refused += 30 - ok;
      eq(await count(uid, 'notes'), n0 + ok, 'every accepted save is visible');
      await no(setDoc(at(phone2, uid, 'notes', newId('n')), D.note()), 'after the lock');
    }
    console.log(`     C4: ${inside} saved before the lock, ${refused} refused`);
    return 310;
  });
  await test('C5', 'The closed marker cannot be changed or removed, and the profile cannot be deleted', async () => {
    const { uid, db } = await world();
    const me = doc(db, 'users', uid);
    await no(deleteDoc(me), 'open profile'); await yes(lock(db, uid), 'lock'); await no(deleteDoc(me), 'closing profile');
    const p = (await getDoc(me)).data();
    for (const o of [{ name: 'left' }, { email: 'x' }, { closingAt: serverTimestamp() }, { createdAt: 1 }, { closedAt: Timestamp.fromMillis(5) }]) await no(setDoc(me, { createdAt: p.createdAt, closingAt: p.closingAt, closedAt: serverTimestamp(), ...o }), `close with ${Object.keys(o)}`);
    await yes(close(db, uid), 'close');
    await no(deleteDoc(me), 'closed marker'); await no(updateDoc(me, { closingAt: null }), 'unlock'); await no(updateDoc(me, { closedAt: deleteField() }), 'reopen');
    await no(setDoc(me, D.profile({ createdAt: p.createdAt })), 'replace'); await no(updateDoc(me, { closedAt: serverTimestamp() }), 're-close');
    return 12;
  });
  await test('C6', '"Keep my account" makes saving work again, and changes nothing else', async () => {
    const { uid, db } = await world();
    await yes(lock(db, uid), 'lock');
    await no(updateDoc(doc(db, 'users', uid), { closingAt: null, name: 'x' }), 'unlock and rename');
    await no(updateDoc(doc(db, 'users', uid), { closingAt: serverTimestamp() }), 'restart the clock');
    await yes(updateDoc(doc(db, 'users', uid), { closingAt: null }), 'unlock');
    await yes(setDoc(at(db, uid, 'notes', 'again'), D.note()), 'note'); await yes(OPS['task progress'](db, uid), 'project task');
    await yes(updateDoc(doc(db, 'users', uid), { theme: 'dark' }), 'theme'); await yes(lock(db, uid), 'lock again');
    return 8;
  });
  await test('C8', 'While locked, everything can be listed and deleted in any project state, twice, and creates no history', async () => {
    let n = 0;
    for (const s of Object.keys(STATES)) {
      const { uid, db } = await world(s);
      await yes(lock(db, uid), 'lock');
      const other = as(uid);
      for (const c of ['projectUpdates', 'tasks', 'projectHistory', 'events', 'goals', 'notes', 'feedback', 'projects']) {
        const snap = await yes(F.getDocsFromServer(collection(db, 'users', uid, c)), `list ${c}`);
        for (const d of snap.docs) { await yes(deleteDoc(d.ref), `delete ${c}, ${s}`); await yes(deleteDoc(at(other, uid, c, d.id)), `delete ${c} again from device 2`); n += 2; }
        eq(await count(uid, c), 0, `${c} empty`);
      }
      await yes(close(db, uid), 'close');
    }
    return n;
  });
  await test('D4', 'Deleting a record that is already gone: allowed for the owner, refused for others', async () => {
    const { uid, db } = await world('deleting');
    for (const c of ['projectUpdates', 'tasks', 'projectHistory']) { await yes(deleteDoc(at(db, uid, c, SAMPLE[c])), c); await yes(deleteDoc(at(as(uid), uid, c, SAMPLE[c])), `${c} again`); await no(deleteDoc(at(as(newId('b')), uid, c, SAMPLE[c])), `${c} by B`); }
    return 9;
  });
  await test('D2s', 'Two devices start and finish the same deletion: the second is refused', async () => {
    const { uid, db } = await world();
    await yes(OPS['deletion started'](db, uid), 'start'); await no(OPS['deletion started'](as(uid), uid), 'start again'); await no(OPS.archived(as(uid), uid), 'archive instead');
    await yes(erase(db, uid), 'finish'); await no(erase(as(uid), uid, { color: 'x' }), 'finish differently');
    return 5;
  });

  // ======================================= Existing app ==========================================
  await test('R5', "Every save today's app makes gives the same result under the old and new rules", async () => {
    const img = (u, k) => ({ url: 'https://res.cloudinary.com/dedht2hi3/image/upload/v1/x.jpg', id: `wedo/users/${u}/${k}/abc` });
    const run = async (e) => {
      const u = 'same-user'; const db = as(u, e); const me = doc(db, 'users', u); const out = [];
      await e.clearFirestore();
      const t = async (name, p) => { try { const v = await p; out.push([name, 'ok', v?.size ?? null]); } catch (x) { out.push([name, x.code, null]); } };
      const A = img(u, 'avatar'), T = img(u, 'task'), N = img(u, 'note');
      await t('note before profile exists', setDoc(at(db, u, 'notes', 'n0'), D.note()));
      await t('profile', setDoc(me, D.profile({ email: `${u}@example.com` })));
      await t('profile wrong email', updateDoc(me, { email: 'other@example.com' }));
      await t('name', updateDoc(me, { name: 'New' })); await t('empty name', updateDoc(me, { name: '' }));
      for (const th of ['dark', 'system', 'neon']) await t(`theme ${th}`, updateDoc(me, { theme: th }));
      await t('avatar', updateDoc(me, { photoURL: A.url, photoPublicId: A.id })); await t('avatar half', updateDoc(me, { photoURL: null })); await t('avatar off', updateDoc(me, { photoURL: null, photoPublicId: null }));
      await t('task', setDoc(at(db, u, 'tasks', 't'), D.task()));
      const legacy = D.task(); delete legacy.imageUrl; delete legacy.imagePublicId;
      await t('task without image fields', setDoc(at(db, u, 'tasks', 't2'), legacy));
      await t('task edit', updateDoc(at(db, u, 'tasks', 't'), { title: 'b', description: 'c', priority: 'low', category: 'health', dueAt: 5, hasTime: false, imageUrl: T.url, imagePublicId: T.id }));
      await t('complete', updateDoc(at(db, u, 'tasks', 't'), { completed: true, completedAt: Date.now() })); await t('reopen', updateDoc(at(db, u, 'tasks', 't'), { completed: false, completedAt: null }));
      await t('complete without time', updateDoc(at(db, u, 'tasks', 't'), { completed: true }));
      await t('long title', updateDoc(at(db, u, 'tasks', 't'), { title: 'x'.repeat(201) })); await t('bad field', updateDoc(at(db, u, 'tasks', 't'), { zzz: 1 })); await t("other's image", updateDoc(at(db, u, 'tasks', 't'), { imageUrl: T.url, imagePublicId: 'wedo/users/other/task/abc' }));
      await t('event', setDoc(at(db, u, 'events', 'e'), D.event())); await t('event edit', updateDoc(at(db, u, 'events', 'e'), { title: 'b', durationMins: 30, location: 'x' })); await t('event bad', updateDoc(at(db, u, 'events', 'e'), { durationMins: 0 }));
      await t('goal', setDoc(at(db, u, 'goals', 'g'), D.goal())); await t('goal steps', updateDoc(at(db, u, 'goals', 'g'), { steps: [{ id: 'a', title: 's', done: true }] })); await t('goal bad', updateDoc(at(db, u, 'goals', 'g'), { steps: 'x' }));
      await t('note', setDoc(at(db, u, 'notes', 'n'), D.note({ imageUrl: N.url, imagePublicId: N.id }))); await t('note edit', updateDoc(at(db, u, 'notes', 'n'), { content: 'b', color: 'red', format: { bold: true, italic: false, underline: false, strike: false }, updatedAt: Date.now() })); await t('note old time', updateDoc(at(db, u, 'notes', 'n'), { content: 'b', updatedAt: 5 }));
      await t('feedback', setDoc(at(db, u, 'feedback', 'f'), D.feedback())); await t('feedback read', getDoc(at(db, u, 'feedback', 'f'))); await t('feedback edit', updateDoc(at(db, u, 'feedback', 'f'), { message: 'x' }));
      for (const [c, o] of [['tasks', 'dueAt'], ['events', 'startAt'], ['goals', 'createdAt'], ['notes', 'updatedAt']]) await t(`list ${c}`, getDocs(query(collection(db, 'users', u, c), orderBy(o, 'desc'))));
      for (const [c, i] of [['tasks', 't'], ['events', 'e'], ['goals', 'g'], ['notes', 'n'], ['feedback', 'f']]) await t(`delete ${c}`, deleteDoc(at(db, u, c, i)));
      const big = writeBatch(db); for (let i = 0; i < 400; i++) big.set(at(db, u, 'notes', `b${i}`), D.note()); await t('batch of 400 notes', big.commit());
      const del = writeBatch(db); for (let i = 0; i < 400; i++) del.delete(at(db, u, 'notes', `b${i}`)); await t('batch delete of 400 notes', del.commit());
      await t('profile delete', deleteDoc(me));
      return out;
    };
    const [a, b] = [await run(old), await run(env)];
    const diff = a.filter((x, i) => JSON.stringify(x) !== JSON.stringify(b[i])).map((x) => x[0]);
    eq(diff, ['profile delete'], 'differences between old and new rules');
    console.log(`     R5: ${a.filter((x) => x[1] === 'ok').length} allowed and ${a.filter((x) => x[1] !== 'ok').length} refused under today's rules`);
    return a.length;
  });

  const failed = summary();
  await env.cleanup(); await old.cleanup();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
