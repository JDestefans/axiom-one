import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseEnvironments } from '../shared/release-environments.mjs';
import { publicBackend } from '../shared/platform.mjs';

const separated = {
  AXIOM_STAGING_SUPABASE_ORIGIN:'https://staging-backend.example.test',
  AXIOM_STAGING_WEB_ORIGIN:'https://staging-web.example.test/',
  AXIOM_COMMERCIAL_SUPABASE_ORIGIN:'https://commercial-backend.example.test',
  AXIOM_COMMERCIAL_WEB_ORIGIN:'https://commercial-web.example.test',
};

test('commercial promotion requires explicit isolated HTTPS origins',()=>{
  assert.throws(()=>releaseEnvironments({}),/staging backend origin/);
  assert.throws(()=>releaseEnvironments({...separated,AXIOM_STAGING_SUPABASE_ORIGIN:publicBackend.url}),/distinct backend/);
  assert.throws(()=>releaseEnvironments({...separated,AXIOM_COMMERCIAL_WEB_ORIGIN:'http://commercial-web.example.test'}),/HTTPS origin/);
  assert.equal(releaseEnvironments(separated).staging.portal,'https://staging-web.example.test');
});
