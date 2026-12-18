// Account deletion with the app's own code (src/services/accountClosing.ts), under the new rules and
// under today's deployed rules (current.rules). Local emulator only.
const fs = require('fs'); const path = require('path'); const { stripTypeScriptTypes } = require('module');
const { F, makeEnv, test, summary, yes, no, eq, newId, D, STATES, COLS } = require('./lib');
const { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch } = F;

/** Loads the TypeScript file as it is, wired to this test's Firestore SDK. */
function loadApp() {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'services', 'accountClosing.ts'), 'utf8');
  let js = stripTypeScriptTypes(src);
  const imp = js.match(/import \{([\s\S]*?)\} from 'firebase\/firestore';/);
  if (!imp || js.split('import ').length !== 2) throw new Error('unexpected imports in accountClosing.ts');
  const names = imp[1].split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type '));
  js = js.replace(imp[0], `const { ${names.join(', ')} } = F;`).replace(/^export /gm, '');
  const exported = [...src.matchAll(/^export (?:async function|function|const) (\w+)/gm)].map((m) => m[1]);
  return new Function('F', `${js}\nreturn { ${exported.join(', ')} };`)(F);
}

(async () => {
  const app = loadApp();
  const env = await makeEnv(process.env.PID || 'demo-account');
  const old = await makeEnv((process.env.PID || 'demo-account') + '-old', path.join(__dirname, 'current.rules'));
  const at = (db, u, c, i) => doc(db, 'users', u, c, i);
  const as = (u, e = env) => e.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
  const admin = async (fn, e = env) => { let out; await e.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
  const size = (u, c, e = env) => admin(async (db) => (await getDocs(collection(db, 'users', u, c))).size, e);
  const profileOf = (u, e = env) => admin(async (db) => (await getDoc(doc(db, 'users', u))).data(), e);
  const images = () => { let n = 0; const f = async () => { n++; }; f.calls = () => n; return f; };

  /** Every kind of record, including projects in all four states and their tasks, updates and history. */
  async function full(e = env) {
    const u = newId('u');
    await admin(async (db) => {
      const b = writeBatch(db);
      b.set(doc(db, 'users', u), D.profile({ email: `${u}@example.com` }));
      for (const [s, o] of Object.entries(STATES)) {
        b.set(at(db, u, 'projects', s), D.project(o));
        b.set(at(db, u, 'tasks', `t-${s}`), D.task({ projectId: s, progress: 30, historyId: 'seed' }));
        b.set(at(db, u, 'projectUpdates', `u-${s}`), D.update(s));
        b.set(at(db, u, 'projectHistory', `h-${s}`), D.entry(s));
      }
      for (let i = 0; i < 30; i++) b.set(at(db, u, 'tasks', `o${i}`), D.task());
      b.set(at(db, u, 'tasks', 'moving'), D.task({ projectId: null, moveTo: 'live', historyId: 'seed' }));
      b.set(at(db, u, 'events', 'e'), D.event()); b.set(at(db, u, 'goals', 'g'), D.goal());
      b.set(at(db, u, 'notes', 'n'), D.note()); b.set(at(db, u, 'feedback', 'f'), D.feedback());
      b.set(at(db, u, 'devices', 'v'), D.device());
      await b.commit();
    }, e);
    return u;
  }
  /** What today's app can have: no project data. */
  async function today(e) {
    const u = newId('u');
    await admin(async (db) => {
      const b = writeBatch(db);
      b.set(doc(db, 'users', u), D.profile({ email: `${u}@example.com` }));
      for (let i = 0; i < 25; i++) b.set(at(db, u, 'tasks', `o${i}`), D.task());
      b.set(at(db, u, 'events', 'e'), D.event()); b.set(at(db, u, 'goals', 'g'), D.goal());
      b.set(at(db, u, 'notes', 'n'), D.note()); b.set(at(db, u, 'feedback', 'f'), D.feedback());
      await b.commit();
    }, e);
    return u;
  }

  await test('A7', 'The delete list names every collection the rules allow', async () => {
    const rules = fs.readFileSync(path.join(__dirname, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
    const inRules = [...rules.matchAll(/match \/(\w+)\/\{\w+\} \{/g)].map((m) => m[1]).filter((c) => c !== 'users').sort();
    eq([...app.ACCOUNT_COLLECTIONS].sort(), inRules, 'delete list vs rules');
    eq([...app.ACCOUNT_COLLECTIONS].sort(), [...COLS].sort(), 'delete list vs test list');
    eq(app.ACCOUNT_COLLECTIONS[app.ACCOUNT_COLLECTIONS.length - 1], 'projects', 'projects go last');
    return 3;
  });

  await test('A1', 'New rules: every record under A is deleted, a blank closed marker stays, user B untouched', async () => {
    const u = await full(), b = await full(); const img = images();
    await yes(app.closeAccount(as(u), u, img), 'close account');
    for (const c of COLS) eq(await size(u, c), 0, `A ${c}`);
    const p = await profileOf(u);
    eq(Object.keys(p).sort(), ['closedAt', 'closingAt', 'createdAt'], 'marker fields');
    eq(img.calls(), 2, 'image deletion calls');
    for (const c of COLS) if (!(await size(b, c))) throw new Error(`user B lost ${c}`);
    eq((await profileOf(b)).name, 'Test', 'B profile');
    return COLS.length * 2 + 3;
  });

  await test('A1b', 'New rules: after closing, the account can never save, edit, reopen or remove the marker', async () => {
    const u = await full(); const db = as(u);
    await app.closeAccount(db, u, images());
    const m = await profileOf(u);
    await no(setDoc(at(db, u, 'notes', 'late'), D.note()), 'new note');
    await no(setDoc(at(db, u, 'tasks', 'late'), D.task()), 'new task');
    await no(setDoc(doc(db, 'users', u), D.profile({ email: `${u}@example.com` })), 'profile recreated');
    await no(updateDoc(doc(db, 'users', u), { closingAt: null }), 'unlock');
    await no(deleteDoc(doc(db, 'users', u)), 'marker deleted');
    await yes(app.closeAccount(db, u, images()), 'running again is harmless');
    eq(await profileOf(u), m, 'marker unchanged');
    return 6;
  });

  await test('A3', 'New rules: interrupted half way, then run again, finishes', async () => {
    const u = await full(); const db = as(u);
    await yes(updateDoc(doc(db, 'users', u), { closingAt: F.serverTimestamp() }), 'lock');
    for (const c of ['projectUpdates', 'notes']) for (const d of (await getDocs(collection(db, 'users', u, c))).docs) await deleteDoc(d.ref);
    await yes(app.closeAccount(db, u, images()), 'resume');
    for (const c of COLS) eq(await size(u, c), 0, c);
    eq('closedAt' in (await profileOf(u)), true, 'closed');
    return COLS.length + 1;
  });

  await test('A4', 'New rules: the image server fails, so nothing is deleted and the lock is lifted', async () => {
    const u = await full(); const db = as(u);
    const before = {}; for (const c of COLS) before[c] = await size(u, c);
    const fail = async () => { throw new Error('image server down'); };
    let msg = ''; try { await app.closeAccount(db, u, fail); } catch (e) { msg = e.message; }
    eq(msg, 'image server down', 'error reported');
    for (const c of COLS) eq(await size(u, c), before[c], c);
    const p = await profileOf(u);
    eq([p.closingAt, 'closedAt' in p, p.name], [null, false, 'Test'], 'profile open again');
    await yes(setDoc(at(db, u, 'notes', 'after'), D.note()), 'normal saving works again');
    return COLS.length + 2;
  });

  await test('C3', 'New rules: a second device keeps saving during deletion; nothing it saves survives', async () => {
    const u = await today(env); const other = as(u);
    let going = true, saved = 0, refused = 0;
    const noise = (async () => { while (going) { try { await setDoc(at(other, u, 'notes', newId('late')), D.note()); saved++; } catch { refused++; } } })();
    await new Promise((r) => setTimeout(r, 150));
    await yes(app.closeAccount(as(u), u, images()), 'close');
    await new Promise((r) => setTimeout(r, 200)); going = false; await noise;
    for (const c of COLS) eq(await size(u, c), 0, c);
    if (!saved || !refused) throw new Error(`the second device did not overlap the lock (saved ${saved}, refused ${refused})`);
    console.log(`     C3: second device saved ${saved} before the lock, ${refused} refused after it, 0 left behind`);
    return COLS.length + 1;
  });

  await test('R5a', "Today's deployed rules: the new code deletes exactly as today's app does", async () => {
    const u = await today(old), b = await today(old); const img = images();
    await yes(app.closeAccount(as(u, old), u, img), 'close account');
    for (const c of ['tasks', 'events', 'goals', 'notes', 'feedback']) eq(await size(u, c, old), 0, c);
    eq(await profileOf(u, old), undefined, 'profile deleted, as today');
    eq(img.calls(), 1, 'image deletion calls');
    eq([await size(b, 'tasks', old), (await profileOf(b, old)).name], [25, 'Test'], 'user B untouched');
    return 8;
  });

  await test('R5b', "Today's deployed rules: the image server fails, so nothing is deleted", async () => {
    const u = await today(old);
    let msg = ''; try { await app.closeAccount(as(u, old), u, async () => { throw new Error('down'); }); } catch (e) { msg = e.message; }
    eq([msg, await size(u, 'tasks', old), (await profileOf(u, old)).name], ['down', 25, 'Test'], 'kept');
    return 3;
  });

  await test('R5c', "Today's committed deletion code under the new rules: refused at the profile, as expected", async () => {
    // The steps of deleteAccount before this change: batch-delete 5 collections, then delete the profile.
    const u = await today(env); const db = as(u);
    for (const c of ['tasks', 'events', 'goals', 'notes', 'feedback']) {
      const s = await getDocs(collection(db, 'users', u, c)); const bt = writeBatch(db); s.docs.forEach((d) => bt.delete(d.ref)); await yes(bt.commit(), c);
    }
    await no(deleteDoc(doc(db, 'users', u)), 'profile delete');
    return 6;
  });

  const f = summary(); await env.cleanup(); await old.cleanup(); process.exit(f ? 1 : 0);
})().catch((e) => { console.log(e.stack); process.exit(1); });
