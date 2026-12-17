// Starts a fresh local emulator, runs one command, then stops the emulator and everything it started.
// Usage: node tests/with-emulator.js <script> [args]. Old logs are kept in tests/results/logs.
const { spawn, spawnSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const logs = path.join(__dirname, 'results', 'logs'); fs.mkdirSync(logs, { recursive: true });
const keepLogs = () => { for (const n of ['firebase-debug.log', 'firestore-debug.log']) { const f = path.join(__dirname, n); if (fs.existsSync(f)) fs.renameSync(f, path.join(logs, `${Date.now()}-${n}`)); } };
const up = () => fetch('http://127.0.0.1:8181/', { signal: AbortSignal.timeout(2000) }).then(() => true, () => false);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  if (await up()) { console.log('An emulator is already running; nothing was started.'); process.exit(2); }
  keepLogs();
  // Wait until the previous emulator has released its ports.
  const busy = () => spawnSync('powershell', ['-NoProfile', '-Command', '@(Get-NetTCPConnection -LocalPort 8181,4410,4510,9150 -ErrorAction SilentlyContinue | Where-Object State -ne TimeWait).Count'], { encoding: 'utf8' }).stdout.trim() !== '0';
  for (let i = 0; i < 30 && busy(); i++) await wait(2000);
  await wait(5000);
  const out = fs.openSync(path.join(logs, `${Date.now()}-emulator-output.txt`), 'w');
  const emu = spawn('C:/Program Files/Git/bin/sh.exe', [path.join(__dirname, 'start-emulator.sh')], { stdio: ['ignore', out, out] });
  let code = 1;
  try {
    for (let i = 0; i < 75 && !(await up()); i++) await wait(2000);
    if (!(await up())) throw new Error('The emulator did not start within 150 seconds (see tests/results/logs)');
    code = await new Promise((r) => spawn(process.execPath, process.argv.slice(2), { stdio: 'inherit' }).on('exit', r));
  } catch (e) { console.log(e.message); }
  const s = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'stop-emulator.ps1')], { encoding: 'utf8' });
  console.log(s.stdout.trim());
  if (s.status !== 0) code = 1;
  process.exit(code ?? 1);
})();
