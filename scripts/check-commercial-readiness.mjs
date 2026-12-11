import { releaseEnvironments } from '../shared/release-environments.mjs';
import { readFile } from 'node:fs/promises';
const gates = JSON.parse(await readFile(new URL('../docs/commercial-gates.json', import.meta.url), 'utf8'));
const required = ['interfaces','native-builds','end-to-end','source-sync','environments','authorization',
  'private-storage','consent','legal','privacy','ai','billing','email','operations','recovery','security',
  'business','distribution','owner'];
const statuses = new Set(['Not started','In development','Implemented','Tested','Accepted','Blocked','Deferred with approval']);
const valid = Array.isArray(gates) && gates.length === required.length && required.every(id =>
  gates.filter(gate => gate.id === id && statuses.has(gate.status) && typeof gate.requirement === 'string' && gate.requirement.trim()).length === 1);
if (!valid) {
  console.error('Invalid commercial readiness register.');
  process.exitCode = 1;
} else {
  const incomplete = gates.filter(gate => gate.status !== 'Accepted' || typeof gate.evidence !== 'string' || !gate.evidence.trim());
  if (incomplete.length) {
    console.error('Commercial launch is blocked.');
    for (const gate of incomplete) console.error(`- ${gate.requirement} (${gate.status})`);
    process.exitCode = 1;
  } else {
    try {
      releaseEnvironments(process.env);
      console.log('All mandatory commercial gates have recorded acceptance evidence and distinct HTTPS origins.');
    } catch(error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
