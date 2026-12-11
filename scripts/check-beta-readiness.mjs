import { readFile } from 'node:fs/promises';
const tier=process.argv[2];
if(!['sandbox','private-beta'].includes(tier)){
  console.error('Choose sandbox or private-beta.');
  process.exit(1);
}
const path=new URL('../docs/beta-gates.json',import.meta.url);
const register=JSON.parse(await readFile(path,'utf8'));
const gates=register[tier];
const required=tier==='sandbox'?4:12;
if(!Array.isArray(gates)||gates.length!==required||new Set(gates.map(gate=>gate.gate)).size!==required){
  console.error('The selected readiness register is incomplete.');
  process.exit(1);
}
const passing=tier==='sandbox'?['Tested','Accepted']:['Accepted'];
const failures=gates.filter(gate=>!passing.includes(gate.status)||!gate.evidence?.trim());
if(failures.length){
  console.error(`${tier} gate is closed.`);
  for(const gate of failures)console.error(`- ${gate.gate} (${gate.status})`);
  process.exitCode=1;
}else{
  console.log(tier==='sandbox'?'Synthetic sandbox gate passed.':'Private beta acceptance evidence recorded.');
}
