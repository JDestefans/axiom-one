import test from 'node:test';
import assert from 'node:assert/strict';
import { createChunkedStorage } from '../src/secure-storage.mjs';
import { recoveryCode,sessionStage,secureIssue } from '../src/auth-contract.mjs';
import { normalizeHealthSample,syntheticHealthAdapter } from '../src/health-contract.mjs';
import { scopedConsentPatch,validatePassword } from '../../../shared/platform.mjs';
import { dayTotals,planState } from '../../../app/fuel/model.mjs';
import { reviewResult } from '../../../app/bio/model.mjs';

test('secure session persists across adapter recreation and cleans up on logout',async()=>{
  const map=new Map();
  const storage={getItem:async key=>map.get(key)??null,setItem:async(key,value)=>{map.set(key,value);},removeItem:async key=>{map.delete(key);}};
  const token='SYNTHETIC'.repeat(600);
  await createChunkedStorage(storage).setItem('token',token);
  const reloaded=createChunkedStorage(storage);
  assert.equal(await reloaded.getItem('token'),token);
  await reloaded.removeItem('token');
  assert.equal(map.size,0);
  assert.equal(await reloaded.getItem('token'),null);
});

test('interrupted refresh preserves the previously committed secure session',async()=>{
  const map=new Map();
  const storage={getItem:async key=>map.get(key)??null,setItem:async(key,value)=>{
    if(key==='token.b.1')throw new Error('Device unavailable');
    map.set(key,value);
  },removeItem:async key=>{map.delete(key);}};
  const adapter=createChunkedStorage(storage);
  await adapter.setItem('token','valid');
  await assert.rejects(adapter.setItem('token','n'.repeat(3000)));
  assert.equal(await adapter.getItem('token'),'valid');
  await adapter.removeItem('token');
  assert.equal(map.size,0);
});

test('invitation activation and consultant restrictions come before native workspace access',()=>{
  const user={app_metadata:{}};
  assert.equal(sessionStage({user:null}),'signin');
  assert.equal(sessionStage({user}),'activation');
  assert.equal(sessionStage({user:{app_metadata:{axiom_temporary_password:true}}}),'temporary');
  assert.equal(sessionStage({user,profile:{role:'consultant',active:true}}),'restricted');
  assert.equal(sessionStage({user,profile:{role:'client',active:false}}),'restricted');
  assert.equal(sessionStage({user,profile:{role:'client',active:true},recovery:true}),'recovery');
  assert.equal(sessionStage({user,profile:{role:'client',active:true}}),'active');
});

test('native deep links accept only a one-time code on the intended callback',()=>{
  assert.equal(recoveryCode('axiomone://auth/callback?code=sample-code-001','axiomone'),'sample-code-001');
  assert.equal(recoveryCode('https://example.test/auth/callback?code=sample-code-001','axiomone','example.test'),'sample-code-001');
  assert.throws(()=>recoveryCode('https://other.test/auth/callback?code=sample-code-001','axiomone','example.test'));
  assert.throws(()=>recoveryCode('axiomone://auth/callback?code=sample-code-001&access_token=example','axiomone'));
  assert.throws(()=>validatePassword('🙂'.repeat(19),'🙂'.repeat(19)));
  assert.equal(validatePassword('synthetic-password','synthetic-password'),'synthetic-password');
});

test('granular revoke preserves the sibling scope and server errors stay sanitized',()=>{
  assert.deepEqual(scopedConsentPatch({core_enabled:true},'guide_enabled',false),{action:'update',values:{guide_enabled:false}});
  assert.throws(()=>scopedConsentPatch(null,'client_id',true));
  assert.match(secureIssue({status:401}),/expired/);
  assert.doesNotMatch(secureIssue({message:'private data'}),/private data/);
});

test('native nutrition and biomarker screens use the existing calculation contracts',()=>{
  assert.equal(dayTotals([{protein_g:20},{protein_g:15}]).protein_g,35);
  assert.equal(planState({fuel_plan_decisions:[]}), 'Proposed');
  const result=reviewResult({raw_name:'glucose',raw_value:'5',raw_unit:'mmol/L',date:'2025-01-01',reference_low:'',reference_high:''},
    [{code:'glucose',name:'Glucose',aliases:[],canonical_unit:'mg/dL'}],
    [{biomarker_code:'glucose',input_unit:'mmol/l',factor:18.0182}]);
  assert.equal(result.normalized,90.091);
});

test('synthetic health reads honor permissions, preserve provenance and deduplicate',async()=>{
  const sample={kind:'steps',unit:'count',value:300,externalId:'fiction-1',startAt:'2025-01-01T00:00:00Z',endAt:'2025-01-01T01:00:00Z'};
  const adapter=syntheticHealthAdapter('healthkit');
  assert.deepEqual(await adapter.read([sample],[]),[]);
  const result=await adapter.read([sample,sample],['steps']);
  assert.equal(result.length,1);
  assert.equal(result[0].provenance,'synthetic');
  assert.equal(result[0].provider,'healthkit');
  assert.throws(()=>normalizeHealthSample('healthkit',{...sample,unit:'kg'}));
});
