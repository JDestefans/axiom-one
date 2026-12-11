import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

function start(command, args, environment = process.env) {
  return spawn(command, args, { stdio: 'inherit', env: environment });
}

async function command(...args) {
  const child = start(...args);
  const [code] = await once(child,'exit');
  if (code !== 0) throw new Error(`Release gate failed: ${args.slice(0,2).flat().join(' ')}`);
}

await command('npm',['test']);
await command('npm',['run','test:agreements:db']);
await command('npm',['audit','--omit=dev']);
await command('npm',['run','build']);
const port = Number(process.env.AXIOM_GATE_PORT ?? 3011);
const origin = `http://localhost:${port}`;
const server = start(process.execPath, ['node_modules/next/dist/bin/next','start','--port',String(port)]);
try {
  let ready = false;
  for (let attempt=0; attempt<40 && server.exitCode===null; attempt++) {
    const response = await fetch(origin,{ signal: AbortSignal.timeout(1500) }).catch(()=>null);
    if (response?.ok) { ready=true; break; }
    await delay(300);
  }
  if (!ready || server.exitCode!==null) throw new Error('The built app did not start for browser verification.');
  const health = await fetch(origin + '/api/health');
  if (!health.ok || (await health.json()).status !== 'ok' || !health.headers.get('cache-control')?.includes('no-store')) {
    throw new Error('Liveness response failed verification.');
  }
  if (!health.headers.get('content-security-policy')?.includes("frame-ancestors 'none'") ||
      health.headers.get('x-content-type-options') !== 'nosniff') {
    throw new Error('Required HTTP response headers are missing.');
  }
  const landing = await fetch(origin + '/about');
  if (!landing.ok || !(await landing.text()).includes('Membership is invitation-only')) {
    throw new Error('The public information page failed verification.');
  }
  await command('npm',['run','test:browser'],{...process.env,AXIOM_LOCAL:origin});
} finally {
  server.kill();
}

await command('npm',['run','test:integration']);
