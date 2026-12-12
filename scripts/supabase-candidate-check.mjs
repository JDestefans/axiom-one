import { PGlite } from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const db=new PGlite();
await db.exec(`
create schema auth;
create role anon;
create role authenticated;
create role service_role;
grant usage on schema auth to authenticated;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
`);
try {
  const dir='supabase/migrations';
  const setupMigrations = readdirSync(dir).filter(name =>
    name.endsWith('.sql') && (name < '20261209070050' || name.endsWith('_versioned_client_agreements.sql') || name.endsWith('_sandbox_membership_ledger.sql') || name.endsWith('_private_beta_controls.sql') || name.endsWith('_beta_access_lifecycle.sql')));
  assert.equal(setupMigrations.length,10);
  for(const file of setupMigrations) {
    await db.exec(readFileSync(dir+'/'+file,'utf8'));
  }
  // The candidate harness uses the actual identity migrations and projections of module tables.
  await db.exec(`
    create table public.core_case_items(client_id uuid,kind text,state text);
    create table public.client_intelligence_consents(client_id uuid,granted boolean);
    create table public.bio_consents(client_id uuid,granted boolean);
    create table public.fuel_consents(client_id uuid,granted boolean);
    create table public.guide_consents(client_id uuid,guide_enabled boolean,core_enabled boolean);
  `);
  const beta=await db.exec('begin;'+readFileSync('supabase/tests/private_beta.sql','utf8')+'rollback;');
  const betaEvidence=beta.flatMap(result=>result.rows).find(row=>typeof row.result==='string');
  assert.ok(betaEvidence);
  console.log(betaEvidence.result);
  const sandbox=await db.exec('begin;'+readFileSync('supabase/tests/sandbox_membership.sql','utf8')+'rollback;');
  const membershipEvidence=sandbox.flatMap(result=>result.rows).find(row=>typeof row.result==='string');
  assert.ok(membershipEvidence);
  console.log(membershipEvidence.result);
  const results=await db.exec('begin;'+readFileSync('supabase/tests/client_agreements.sql','utf8')+'commit;');
  const evidence=results.flatMap(result=>result.rows).find(row=>typeof row.result==='string');
  assert.ok(evidence);
  console.log(evidence.result);
  const started=Date.now();
  const snapshot=await db.dumpDataDir('gzip');
  const digest=createHash('sha256').update(new Uint8Array(await snapshot.arrayBuffer())).digest('hex');
  const restored=new PGlite({loadDataDir:snapshot});
  try {
    const [{rows:[totals]}]=await restored.exec(
      'select (select count(*)::int from axiom_private.agreement_versions) versions, '+
      '(select count(*)::int from axiom_private.agreement_acceptances) receipts'
    );
    assert.deepEqual(totals,{versions:4,receipts:1});
    const verification=await restored.exec(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000003","role":"authenticated"}',true);
      select count(*)::int as receipts from public.agreement_catalog() where accepted_at is not null;
      rollback;
    `);
    assert.equal(verification.flatMap(result=>result.rows).find(row=>row.receipts!==undefined).receipts,0);
    console.log(`Synthetic agreement backup restored in ${Date.now()-started} ms; verified SHA-256 ${digest}.`);
  } finally {
    await restored.close();
  }
} catch(error) {
  console.error(error.message,error.code,error.detail,error.where);
  process.exitCode=1;
} finally { await db.close(); }
