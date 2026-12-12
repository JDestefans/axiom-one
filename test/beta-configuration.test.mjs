import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyBetaConfiguration,httpsOrigin} from '../shared/beta-configuration.mjs';
import {publicBackend} from '../shared/platform.mjs';

const isolated={NEXT_PUBLIC_AXIOM_ENV:'beta',NEXT_PUBLIC_AXIOM_PORTAL:'https://beta.example.test',
  NEXT_PUBLIC_SUPABASE_URL:'https://beta-backend.example.test',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};

test('beta build requires explicit isolated destinations and a publishable key',()=>{
  assert.throws(()=>verifyBetaConfiguration({NEXT_PUBLIC_AXIOM_ENV:'beta'}));
  assert.throws(()=>verifyBetaConfiguration({...isolated,NEXT_PUBLIC_AXIOM_PORTAL:publicBackend.portal}));
  assert.throws(()=>verifyBetaConfiguration({...isolated,NEXT_PUBLIC_SUPABASE_URL:publicBackend.url}));
  assert.throws(()=>verifyBetaConfiguration({...isolated,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_secret_fixture'}));
  assert.throws(()=>verifyBetaConfiguration({...isolated,AXIOM_AI_SUPABASE_URL:publicBackend.url}));
  assert.doesNotThrow(()=>verifyBetaConfiguration(isolated));
  assert.doesNotThrow(()=>verifyBetaConfiguration({}));
});
test('portal origin rejects cleartext, path, credentials and queries',()=>{
  for(const value of ['http://beta.example.test','https://beta.example.test/callback','https://a:b@beta.example.test','https://beta.example.test/?q=1']){
    assert.throws(()=>httpsOrigin(value));
  }
  assert.equal(httpsOrigin('https://beta.example.test/'),'https://beta.example.test');
});
