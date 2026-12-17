// Breaks one protection at a time, in a temporary copy of the rules. The tests must notice every one.
// Runs strictly one after another and saves each result, so it can be stopped and continued.
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFile } = require('child_process');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'firebase', 'firestore.rules'), 'utf8');
const M = [
  ['ownership', 'request.auth.uid == userId', 'true'],
  ['account lock', "get(me(uid)).data.get('closingAt', null) == null", 'true'],
  ['project must be live after the save', "getAfter(node(uid, 'projects', pid)).data.state == 'live'", 'true'],
  ['project must be live before the save', "get(node(uid, 'projects', pid)).data.state == 'live'", 'true'],
  ['entry must be new', "!exists(node(uid, 'projectHistory', entryId)) &&", ''],
  ['entry is for this record', 'return e.projectId == pid && e.itemType == type && e.itemId == itemId;', 'return true;'],
  ['entry lists every change', "b.diff(a).affectedKeys().hasOnly(e.fields.concat(['historyId']))", 'true'],
  ['entry lists nothing extra', 'b.diff(a).affectedKeys().hasAll(e.fields) &&', ''],
  ['field listed once', 'e.fields.toSet().size() == e.fields.size() &&', ''],
  ['entry uses server time', 'd.at == request.time', 'true'],
  ['erase clears everything', "incoming().name == '' && incoming().description == '' &&", ''],
  ['erase changes nothing else', "changedKeys().hasOnly(['state', 'name', 'description', 'startAt', 'dueAt']) &&", ''],
  ['joining or leaving changes nothing else', "return changedKeys().hasOnly(['projectId', 'historyId', 'moveTo']);", 'return true;', 'and', "b.diff(a).affectedKeys().hasOnly(['projectId', 'historyId', 'moveTo'])", 'true'],
  ['no completion with progress', "!changedKeys().hasAll(['completed', 'progress']) &&", '', 'and', "!e.fields.hasAll(['completed', 'progress']) &&", ''],
  ['progress range', 'd.progress >= 0 && d.progress <= 100', 'true'],
  ['whole-number progress', 'd.progress is int &&', ''],
  ['history cannot be deleted', "canCleanUp(userId, resource.data.projectId) || !accountOpen(userId));\n      }\n\n      match /notes", "true);\n      }\n\n      match /notes"],
  ['project record stays', 'allow delete: if isOwner(userId) && (resource == null || !accountOpen(userId));', 'allow delete: if isOwner(userId);'],
  ['profile stays', 'allow delete: if false;', 'allow delete: if isOwner(userId);'],
  ['task deletion needs an entry', "hasNewEntry(userId, tid + '_deleted', resource.data.projectId, 'task', tid)", 'true'],
  ['deleted entry proves deletion', "!existsAfter(node(uid, col, e.itemId)) &&", ''],
  ['entry numbers are true', "e.to == (e.kind == 'progress' ? b.get('progress', 0) : null)", 'true'],
  ['entry title is true', 'e.title == itemTitle(e, b) &&\n        (e.kind', '(e.kind'],
  ['list items are text', 'l[i + 4] is string', 'true'],
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mut-'));
const run = (m, i) => new Promise((done) => {
  let t = src;
  for (let k = 1; k < m.length; k += 3) { if (t.split(m[k]).length !== 2) return done([m[0], `BAD MUTATION (${t.split(m[k]).length - 1} places)`]); t = t.replace(m[k], () => m[k + 1]); }
  const f = path.join(dir, `${i}.rules`); fs.writeFileSync(f, t);
  execFile(process.execPath, [path.join(__dirname, 'rules.test.js')], { env: { ...process.env, RULES: f, PID: `demo-mut${i}` }, maxBuffer: 1e8, timeout: 180000, killSignal: 'SIGKILL' }, (e, out, err) => {
    if (e && e.killed) return done([m[0], 'TIMED OUT after 3 minutes']);
    const last = out.trim().split('\n').pop();
    done([m[0], /failed: /.test(last) ? `noticed by ${last.split('failed: ')[1]}` : `NOT NOTICED: ${last} ${err.slice(0, 200)}`]);
  });
});
(async () => {
  const hash = require('crypto').createHash('sha256').update(src).digest('hex').slice(0, 12);
  const file = path.join(__dirname, '..', 'results', `mutate-${hash}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const done = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const from = Number(process.env.FROM || 1), to = Number(process.env.TO || M.length);   // run a part only
  for (const [i, m] of M.entries()) {
    if (i + 1 < from || i + 1 > to) continue;
    if (!done[m[0]]) {
      const t0 = Date.now();
      const [, result] = await run(m, i);
      if (result.startsWith('noticed')) { done[m[0]] = result; fs.writeFileSync(file, JSON.stringify(done, null, 2)); }
      console.log(`${String(i + 1).padStart(2)}/${M.length} ${m[0].padEnd(42)} ${result} (${Math.round((Date.now() - t0) / 1000)}s)`);
      await new Promise((r) => setTimeout(r, 3000));   // let the CPU rest
    } else console.log(`${String(i + 1).padStart(2)}/${M.length} ${m[0].padEnd(42)} ${done[m[0]]} (saved)`);
  }
  fs.rmSync(dir, { recursive: true });
  console.log(`\n${Object.keys(done).length} of ${M.length} noticed`);
})();
