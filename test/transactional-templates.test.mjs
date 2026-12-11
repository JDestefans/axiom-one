import test from 'node:test';
import assert from 'node:assert/strict';
import { transactionalTemplate } from '../app/communications/templates.mjs';

const portal='https://portal.example.test';
const authOrigin='https://auth.example.test';
const recovery=authOrigin+'/auth/v1/verify?type=recovery&token=synthetic-code&redirect_to='+encodeURIComponent(portal);

test('ordinary notices omit client data and point to the secure workspace',()=>{
  const message=transactionalTemplate('message',{portal, rawMessage:'Private fixture message'});
  assert.match(message.text,/https:\/\/portal\.example\.test\//);
  assert.doesNotMatch(message.text,/Private fixture message/);
  assert.throws(()=>transactionalTemplate('privacy',{portal:portal+'/?health=synthetic'}),/origin/);
});

test('invitation and recovery links enforce an allowlisted authentication origin, type and return destination',()=>{
  assert.match(transactionalTemplate('recovery',{portal,authOrigin,actionLink:recovery}).text,/synthetic-code/);
  assert.throws(()=>transactionalTemplate('recovery',{portal,authOrigin,actionLink:recovery.replace('auth.example.test','other.example.test')}));
  assert.throws(()=>transactionalTemplate('recovery',{portal,authOrigin,actionLink:recovery.replace('recovery','invite')}));
  assert.throws(()=>transactionalTemplate('recovery',{portal,authOrigin,actionLink:recovery.replace('portal.example.test','other.example.test')}));
});
