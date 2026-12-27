// Runs every rules test script one after another against the emulator that is already running.
// Usage: node tests/with-emulator.js tests/run-all.js
const { spawnSync } = require('child_process'); const path = require('path');
const { pathToFileURL } = require('url');
const app = (file) => [`--import`, pathToFileURL(path.join(__dirname, 'app', 'register.mjs')).href, path.join(__dirname, 'app', file)];
const appScripts = {
  'app flows': app('flows.mjs'),
  'home projects': app('home-projects.mjs'),
  'planner': app('planner.mjs'),
  'planner flows': app('planner-flows.mjs'),
  'reminder': app('reminder.mjs'),
  'push devices': app('push-devices.mjs'),
  'alarms': app('alarms.mjs'),
  'alarm service': app('alarm-service.mjs'),
  // The push server (server/push/test, run against its lib: build it first with `npm --prefix server/push run build`).
  'push server': ['--test', ...['schedule', 'sweep', 'tasks', 'run'].map((f) => path.join(__dirname, '..', 'server', 'push', 'test', `${f}.test.js`))],
};
const scripts = ['rules.test.js', 'double.js', 'bulk.js', 'account.js', 'limits.js', 'headroom.js', 'devices.js', ...Object.keys(appScripts)];
let failed = [];
for (const s of scripts) {
  console.log(`\n===== ${s} =====`);
  const args = appScripts[s] ?? [path.join(__dirname, 'rules', s)];
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', timeout: 900000 });
  if (r.status !== 0) failed.push(`${s} (exit ${r.status ?? r.signal})`);
}
console.log(`\n===== ${scripts.length - failed.length} of ${scripts.length} scripts passed${failed.length ? ': FAILED ' + failed.join(', ') : ''} =====`);
process.exit(failed.length ? 1 : 0);
