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
  await command('npm',['run','test:browser'],{...process.env,AXIOM_LOCAL:origin});
} finally {
  server.kill();
}

await command('npm',['run','test:integration']);
