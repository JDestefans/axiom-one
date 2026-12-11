import test from 'node:test';
import assert from 'node:assert/strict';
import {exportClientRecords} from '../shared/client-export.mjs';

function fixture(role='client') {
  const requests=[];
  const db={
    auth:{getUser:async()=>({data:{user:{id:'identity'}}})},
    from(table){
      let selectedColumns, owner;
      const query={
        select(columns){selectedColumns=columns;return query;},
        eq(key,id){owner={key,id};return query;},
        maybeSingle:async()=>({data:{id:'identity',role,active:true,display_name:'Synthetic client'}}),
        order:()=>query,
        limit:async()=>{requests.push({table,owner,selectedColumns});return {data:[]};},
      };
      return query;
    },
  };
  return {db,requests};
}

test('client export verifies identity and limits every collection to that client',async()=>{
  const {db,requests}=fixture();
  const payload=await exportClientRecords(db,'identity');
  assert.equal(payload.profile.display_name,'Synthetic client');
  assert.ok(Object.hasOwn(payload.records,'guide_turns'));
  assert.ok(Object.hasOwn(payload.records,'bio_observations'));
  assert.ok(!Object.hasOwn(payload.records,'core_case_items'));
  assert.ok(requests.every(request=>request.owner.key==='client_id'&&request.owner.id==='identity'));
  assert.ok(requests.every(request=>!request.selectedColumns.includes('*')));
});

test('client export refuses a consultant or a mismatched client identity before querying records',async()=>{
  const consultant=fixture('consultant');
  await assert.rejects(exportClientRecords(consultant.db,'identity'),/unavailable/);
  await assert.rejects(exportClientRecords(consultant.db,'someone-else'),/sign in again/i);
  assert.deepEqual(consultant.requests,[]);
});
