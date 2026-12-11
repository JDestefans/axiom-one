import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptanceRequest, agreementDownload, pendingAgreements } from '../shared/agreements.mjs';

const current = {id:'fixture',kind:'coaching',revision:2,title:'Synthetic agreement',content:'Fixture legal text',
  mandatory:true,is_current:true,document_sha256:'a'.repeat(64),effective_at:'2026-01-01T00:00:00Z'};

test('a new mandatory version requires acceptance independently of prior and optional versions',()=>{
  const old={...current,revision:1,is_current:false,accepted_at:'2026-01-01T00:00:00Z'};
  const optional={...current,kind:'optional',mandatory:false};
  assert.deepEqual(pendingAgreements([old,optional,current]),[current]);
  assert.throws(()=>acceptanceRequest(current,false));
  assert.throws(()=>acceptanceRequest(old,true));
  assert.deepEqual(acceptanceRequest(current,true),{agreement:'fixture',expected_hash:'a'.repeat(64),affirmed:true});
});

test('receipt preserves exact text with version, acceptance time and SHA-256',()=>{
  const accepted_at='2026-02-01T00:00:00Z';
  const download=agreementDownload({...current,accepted_at});
  assert.equal(download.filename,'AXIOM-coaching-v2.txt');
  assert.ok(download.text.includes(accepted_at));
  assert.ok(download.text.includes(current.document_sha256));
  assert.ok(download.text.endsWith(current.content));
  assert.throws(()=>agreementDownload(current));
});
