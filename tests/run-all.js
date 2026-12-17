// Runs every rules test script one after another against the emulator that is already running.
// Usage: node tests/with-emulator.js tests/run-all.js
const { spawnSync } = require('child_process'); const path = require('path');
const { pathToFileURL } = require('url');
const appFlows = [`--import`, pathToFileURL(path.join(__dirname, 'app', 'register.mjs')).href, path.join(__dirname, 'app', 'flows.mjs')];
const scripts = ['rules.test.js', 'double.js', 'bulk.js', 'account.js', 'limits.js', 'headroom.js', 'app flows'];
let failed = [];
for (const s of scripts) {
  console.log(`\n===== ${s} =====`);
  const args = s === 'app flows' ? appFlows : [path.join(__dirname, 'rules', s)];
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', timeout: 900000 });
  if (r.status !== 0) failed.push(`${s} (exit ${r.status ?? r.signal})`);
}
console.log(`\n===== ${scripts.length - failed.length} of ${scripts.length} scripts passed${failed.length ? ': FAILED ' + failed.join(', ') : ''} =====`);
process.exit(failed.length ? 1 : 0);
