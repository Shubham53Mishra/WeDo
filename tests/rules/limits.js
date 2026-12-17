// Does the local emulator enforce Firebase's documented limits? Probe rules, demo project only.
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const F = require('firebase/firestore'); F.setLogLevel('silent');
const tree = (a) => a.length === 1 ? a[0] : `(${tree(a.slice(0, a.length >> 1))} && ${tree(a.slice(a.length >> 1))})`;
const get = (from, to, same) => tree(Array.from({ length: to - from }, (_, i) => `g('${same ? 'x' : 'x' + (from + i)}')`));
const rules = `rules_version='2';
service cloud.firestore { match /databases/{database}/documents {
  function g(id) { return get(/databases/$(database)/documents/d/$(id)).data.v == 1; }
  function e10() { return ${tree(Array(10).fill('1 + 1 == 2'))}; }
  function e50() { return ${tree(Array(5).fill('e10()'))}; }
  match /a10/{i} { allow write: if ${get(0, 10)}; }
  match /a11/{i} { allow write: if ${get(0, 11)}; }
  match /s30/{i} { allow write: if ${get(0, 30, true)}; }
  match /b7/{i} { allow write: if ${get(0, 7)}; }
  match /c7/{i} { allow write: if ${get(7, 14)}; }
  match /e7/{i} { allow write: if ${get(14, 21)}; }
  match /n150/{i} { allow write: if ${tree(Array(3).fill('e50()'))}; }
  match /n600/{i} { allow write: if ${tree(Array(12).fill('e50()'))}; }
} }`;
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-limits', firestore: { host: '127.0.0.1', port: 8181, rules } });
  await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); const b = F.writeBatch(db); b.set(F.doc(db, 'd/x'), { v: 1 }); for (let i = 0; i < 30; i++) b.set(F.doc(db, 'd/x' + i), { v: 1 }); await b.commit(); });
  const db = env.authenticatedContext('u').firestore();
  const go = async (n, ...cols) => { const b = F.writeBatch(db); cols.forEach((c) => b.set(F.doc(db, c, 'i'), { v: 1 })); try { await b.commit(); console.log(n, 'allowed'); } catch (e) { console.log(n, 'REFUSED', e.message.slice(0, 200).replace(/\n/g, ' ')); } };
  await go('10 different lookups, one operation:', 'a10');
  await go('11 different lookups, one operation:', 'a11');
  await go('same lookup 30 times:', 's30');
  await go('14 different lookups, one batch:', 'b7', 'c7');
  await go('21 different lookups, one batch:', 'b7', 'c7', 'e7');
  await go('150 comparisons (several hundred expressions):', 'n150');
  await go('600 comparisons (well over 1,000 expressions):', 'n600');
  await env.cleanup();
})().catch((e) => { console.log(e.message.slice(0, 600)); process.exit(1); });
