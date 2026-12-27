import { isAllowed } from '../src/auth.js';

/** An outside scheduler gives up after 30 seconds, so nothing new starts after 20. */
const LIMIT_MS = 20_000;

/** Called every 5 minutes by a free outside scheduler (cron-job.org) with the shared secret. */
async function run(request: Request) {
  const json = (status: number, body: object) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!isAllowed(request.headers.get('authorization'), process.env.PUSH_SECRET)) return json(401, { error: 'Unauthorized' });
  try {
    // Loaded only for allowed calls, so strangers cost next to nothing.
    const [{ firebase }, { runPush }] = await Promise.all([import('../src/firebase.js'), import('../src/run.js')]);
    const { db, messaging } = firebase();
    const now = Date.now();
    const { ok } = await runPush(db, messaging, now, { deadline: now + LIMIT_MS });
    return json(ok ? 200 : 500, { ok });
  } catch (e) {
    console.error(e);
    return json(500, { ok: false });
  }
}

export const GET = run;
export const POST = run;
