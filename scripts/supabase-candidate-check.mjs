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
-- Storage metadata stand-in. Application migrations are responsible for all policies.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid not null unique default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,primary key(bucket_id,name));
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name,'/'))[1:cardinality(string_to_array(name,'/'))-1]
$$;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
`);
try {
  const dir='supabase/migrations';
  for(const file of readdirSync(dir).filter(name=>name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(dir+'/'+file,'utf8'));
  }
  const tests='supabase/tests';
  for(const file of readdirSync(tests).filter(name=>name.endsWith('.sql')&&name!=='client_agreements.sql').sort()){
    const close=file==='rc1_personas.sql'?'commit;':'rollback;';
    const suite=await db.exec('begin;'+readFileSync(tests+'/'+file,'utf8')+close);
    const evidence=suite.flatMap(result=>result.rows).find(row=>typeof row.result==='string');
    assert.ok(evidence,file+' did not return verification evidence');
    console.log(evidence.result);
  }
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
      '(select count(*)::int from axiom_private.agreement_acceptances) receipts, '+
      '(select count(*)::int from public.bio_observations) observations, '+
      '(select count(*)::int from storage.objects) objects'
    );
    assert.deepEqual(totals,{versions:4,receipts:1,observations:2,objects:2});
    const verification=await restored.exec(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claims','{"sub":"e1900000-0000-4000-8000-000000000003","role":"authenticated"}',true);
      select count(*)::int as receipts from public.agreement_catalog() where accepted_at is not null;
      rollback;
    `);
    assert.equal(verification.flatMap(result=>result.rows).find(row=>row.receipts!==undefined).receipts,0);
    console.log(`Synthetic database backup restored in ${Date.now()-started} ms; verified SHA-256 ${digest}.`);
  } finally {
    await restored.close();
  }
} catch(error) {
  console.error(error.message,error.code,error.detail,error.where);
  process.exitCode=1;
} finally { await db.close(); }
