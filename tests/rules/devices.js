// users/{uid}/devices/{deviceId}: a phone's push registration for the daily reminder. Local emulator only.
const { F, makeEnv, test, summary, yes, no, eq, newId, D } = require('./lib');
const { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp } = F;

const device = (o = {}) => ({
  token: 'fcm-token-abc', platform: 'android', timeZone: 'Asia/Kolkata', enabled: true, hour: 8, minute: 30,
  nextSendAt: Date.now() + 3600000, lastSent: null, updatedAt: Date.now(), ...o,
});

(async () => {
  const env = await makeEnv(process.env.PID || 'demo-devices');
  const as = (u) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
  const admin = async (fn) => { let out; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore()); }); return out; };
  const at = (db, u, id) => doc(db, 'users', u, 'devices', id);
  async function user() {
    const u = newId('u');
    await admin((db) => setDoc(doc(db, 'users', u), D.profile()));
    return u;
  }

  await test('V1', 'Owner creates, reads, lists, updates and deletes their device', async () => {
    const u = await user(); const db = as(u); const id = newId('d');
    await yes(setDoc(at(db, u, id), device()), 'create');
    await yes(getDoc(at(db, u, id)), 'get');
    await yes(getDocs(collection(db, 'users', u, 'devices')), 'list');
    await yes(setDoc(at(db, u, id), device({ hour: 21, minute: 5, updatedAt: Date.now() })), 'update time');
    await yes(setDoc(at(db, u, id), device({ enabled: false, nextSendAt: null, updatedAt: Date.now() })), 'turn off');
    await yes(updateDoc(at(db, u, id), { token: 'new-token', updatedAt: Date.now() }), 'token refresh');
    await yes(deleteDoc(at(db, u, id)), 'delete');
    return 7;
  });

  await test('V2', "Another user and signed-out visitors can't touch it", async () => {
    const u = await user(); const id = newId('d');
    await admin((db) => setDoc(at(db, u, id), device()));
    const other = as(newId('o')); const anon = env.unauthenticatedContext().firestore();
    for (const [db, who] of [[other, 'other user'], [anon, 'signed out']]) {
      await no(getDoc(at(db, u, id)), `${who} get`);
      await no(getDocs(collection(db, 'users', u, 'devices')), `${who} list`);
      await no(setDoc(at(db, u, id), device({ token: 'hijack' })), `${who} overwrite`);
      await no(setDoc(at(db, u, newId('d')), device()), `${who} create`);
      await no(deleteDoc(at(db, u, id)), `${who} delete`);
    }
    return 10;
  });

  await test('V3', 'Missing or extra fields are refused', async () => {
    const u = await user(); const db = as(u);
    for (const k of Object.keys(device())) {
      const d = device(); delete d[k];
      await no(setDoc(at(db, u, newId('d')), d), `missing ${k}`);
    }
    await no(setDoc(at(db, u, newId('d')), device({ extra: 1 })), 'extra field');
    return Object.keys(device()).length + 1;
  });

  await test('V4', 'Every field is checked: types and bounds', async () => {
    const u = await user(); const db = as(u);
    const bad = {
      'empty token': { token: '' }, 'token too long': { token: 'x'.repeat(4097) }, 'token number': { token: 5 },
      'platform web': { platform: 'web' }, 'timeZone empty': { timeZone: '' }, 'timeZone too long': { timeZone: 'A'.repeat(65) },
      'timeZone bad chars': { timeZone: 'Asia/Kolkata; drop' }, 'enabled string': { enabled: 'yes' },
      'hour 24': { hour: 24 }, 'hour -1': { hour: -1 }, 'hour 8.5': { hour: 8.5 }, 'minute 60': { minute: 60 },
      'minute string': { minute: '5' }, 'nextSendAt negative': { nextSendAt: -1 }, 'nextSendAt string': { nextSendAt: 'soon' },
      'updatedAt old': { updatedAt: Date.now() - 3600000 }, 'updatedAt future': { updatedAt: Date.now() + 3600000 },
      'updatedAt server time': { updatedAt: serverTimestamp() },
    };
    for (const [label, o] of Object.entries(bad)) await no(setDoc(at(db, u, newId('d')), device(o)), label);
    await yes(setDoc(at(db, u, newId('d')), device({ token: 'x'.repeat(4096), timeZone: 'America/Argentina/Buenos_Aires', hour: 0, minute: 0 })), 'edges ok');
    await yes(setDoc(at(db, u, newId('d')), device({ platform: 'ios', timeZone: 'Etc/GMT+5', hour: 23, minute: 59 })), 'other edges ok');
    return Object.keys(bad).length + 2;
  });

  await test('V5', 'nextSendAt is set exactly when the reminder is on', async () => {
    const u = await user(); const db = as(u);
    await no(setDoc(at(db, u, newId('d')), device({ enabled: true, nextSendAt: null })), 'on without time');
    await no(setDoc(at(db, u, newId('d')), device({ enabled: false, nextSendAt: Date.now() })), 'off with time');
    const id = newId('d');
    await yes(setDoc(at(db, u, id), device()), 'valid');
    await no(updateDoc(at(db, u, id), { enabled: false, updatedAt: Date.now() }), 'update into off with time');
    return 3;
  });

  await test('V6', 'Only the server sets lastSent', async () => {
    const u = await user(); const db = as(u); const id = newId('d');
    const slot = '2026-12-18T08:30';
    await no(setDoc(at(db, u, newId('d')), device({ lastSent: slot })), 'create with lastSent');
    await no(setDoc(at(db, u, newId('d')), device({ lastSentDay: '2026-12-18' })), 'old field name');
    await yes(setDoc(at(db, u, id), device()), 'create');
    await no(updateDoc(at(db, u, id), { lastSent: slot, updatedAt: Date.now() }), 'client sets it');
    await admin((a) => updateDoc(at(a, u, id), { lastSent: slot }));
    await no(updateDoc(at(db, u, id), { lastSent: null, updatedAt: Date.now() }), 'client clears it');
    await no(updateDoc(at(db, u, id), { lastSent: '2026-12-18T21:00', updatedAt: Date.now() }), 'client changes it');
    await yes(updateDoc(at(db, u, id), { hour: 9, nextSendAt: Date.now() + 60000, updatedAt: Date.now() }), 'new time keeps it');
    await yes(updateDoc(at(db, u, id), { enabled: false, nextSendAt: null, updatedAt: Date.now() }), 'turning off keeps it');
    eq((await admin(async (a) => (await getDoc(at(a, u, id))).data())).lastSent, slot, 'kept');
    await no(setDoc(at(db, u, id), device({ lastSent: null })), 'full overwrite dropping it');
    // The value the server writes must still pass a later client edit; anything longer is refused.
    const long = newId('d');
    await yes(setDoc(at(db, u, long), device()), 'create');
    await admin((a) => updateDoc(at(a, u, long), { lastSent: 'x'.repeat(17) }));
    await no(updateDoc(at(db, u, long), { hour: 10, updatedAt: Date.now() }), 'edit with an over-long lastSent');
    return 12;
  });

  await test('V7', 'While the account is closing: no creates or edits, but delete still works', async () => {
    const u = await user(); const db = as(u); const id = newId('d');
    await yes(setDoc(at(db, u, id), device()), 'before closing');
    await yes(updateDoc(doc(db, 'users', u), { closingAt: serverTimestamp() }), 'start closing');
    await no(setDoc(at(db, u, newId('d')), device()), 'create while closing');
    await no(updateDoc(at(db, u, id), { hour: 9, updatedAt: Date.now() }), 'edit while closing');
    await yes(deleteDoc(at(db, u, id)), 'delete while closing');
    return 4;
  });

  await test('V8', 'Device ids must be plain ids', async () => {
    const u = await user(); const db = as(u);
    await no(setDoc(at(db, u, 'bad.id'), device()), 'dot in id');
    await no(setDoc(at(db, u, 'x'.repeat(141)), device()), 'id too long');
    await yes(setDoc(at(db, u, 'install_Ab-9'), device()), 'plain id');
    return 3;
  });

  const notify = (o = {}) => ({ reminders: true, upcoming: false, upcomingMins: 30, overdue: true, ...o });

  await test('V9', 'alerts, notify and syncedAt are optional and checked; syncedAt is only the server time', async () => {
    const u = await user(); const db = as(u); const other = as(newId('o'));
    for (const alerts of ['new', 'on', 'off']) await yes(setDoc(at(db, u, newId('d')), device({ alerts })), alerts);
    for (const alerts of ['yes', '', true, null, 1]) await no(setDoc(at(db, u, newId('d')), device({ alerts })), `refused ${alerts}`);
    for (const upcomingMins of [10, 30, 60]) await yes(setDoc(at(db, u, newId('d')), device({ notify: notify({ upcomingMins }) })), 'notify');
    const { overdue, ...short } = notify();
    for (const n of [null, 'x', {}, short, notify({ upcomingMins: 5 }), notify({ overdue: 'yes' }), notify({ extra: true })]) {
      await no(setDoc(at(db, u, newId('d')), device({ notify: n })), `refused ${JSON.stringify(n)}`);
    }
    const id = newId('d');
    await yes(setDoc(at(db, u, id), device({ syncedAt: serverTimestamp() })), 'server time');
    await yes(updateDoc(at(db, u, id), { alerts: 'off', updatedAt: Date.now() }), 'kept on other edits');
    await yes(updateDoc(at(db, u, id), { syncedAt: serverTimestamp(), updatedAt: Date.now() }), 'moved on');
    for (const syncedAt of [Date.now(), new Date(), new Date(Date.now() + 86400000), 'now']) {
      await no(updateDoc(at(db, u, id), { syncedAt, updatedAt: Date.now() }), 'phone clock refused');
      await no(setDoc(at(db, u, newId('d')), device({ syncedAt })), 'phone clock refused on create');
    }
    await no(updateDoc(at(other, u, id), { alerts: 'off', updatedAt: Date.now() }), 'another user');
    return 30;
  });

  await test('V10', "The server's own records are closed to every client", async () => {
    const u = await user(); const db = as(u); const other = as(newId('o'));
    for (const path of [['taskAlerts', `${u}_d_overdue_t`], ['system', 'taskSweep']]) {
      await admin((a) => setDoc(doc(a, ...path), { at: 1 }));
      for (const c of [db, other]) {
        await no(getDoc(doc(c, ...path)), 'read');
        await no(setDoc(doc(c, ...path), { at: 2 }), 'write');
        await no(deleteDoc(doc(c, ...path)), 'delete');
      }
    }
    return 12;
  });

  await test('V11', 'A task reminder is a time or null, and optional', async () => {
    const u = await user(); const db = as(u); const other = as(newId('o'));
    const task = (o = {}) => ({ title: 'T', description: '', priority: 'low', category: 'work', dueAt: Date.now(), hasTime: true,
      completed: false, completedAt: null, createdAt: Date.now(), ...o });
    const t = (c, id) => doc(c, 'users', u, 'tasks', id);
    const id = newId('t');
    await yes(setDoc(t(db, id), task()), 'without');
    await yes(updateDoc(t(db, id), { remindAt: Date.now() + 60000 }), 'set');
    await yes(updateDoc(t(db, id), { remindAt: null }), 'removed');
    await yes(setDoc(t(db, newId('t')), task({ remindAt: 5 })), 'on create');
    for (const remindAt of [-1, 'soon', true, new Date(), {}]) await no(updateDoc(t(db, id), { remindAt }), `refused ${remindAt}`);
    await no(updateDoc(t(other, id), { remindAt: 5 }), 'another user');
    return 10;
  });

  const bad = summary();
  await env.cleanup();
  process.exit(bad ? 1 : 0);
})();
