import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { setTimeout as delay } from 'node:timers/promises';
import { publicBackend } from '../shared/platform.mjs';

const port=process.env.AXIOM_MOBILE_BROWSER_PORT??'3020';
const origin='http://localhost:'+port;
const server=spawn('python3',['-m','http.server',port,'--directory','apps/mobile/dist/all'],{stdio:'ignore'});
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.AXIOM_CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  let ready=false;
  for(let attempt=0;attempt<30;attempt++){
    if(await fetch(origin).then(response=>response.ok).catch(()=>false)){ready=true;break;}
    await delay(200);
  }
  assert(ready,'Mobile preview failed to start.');
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  const failures=[];
  const writes=[];
  const id='10000000-0000-4000-8000-000000000001';
  const user={id,aud:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{}};
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const agreement={id:'mobile-agreement',kind:'mobile_consent',revision:1,title:'Synthetic mobile consent',
    summary:'Synthetic agreement for this test.',content:'Synthetic mobile agreement body.',mandatory:true,is_current:true,
    document_sha256:'b'.repeat(64),effective_at:'2026-01-01T00:00:00Z',accepted_at:null};
  let adultConfirmed=false;
  const tables={
    guide_consents:[{client_id:id,guide_enabled:true,core_enabled:true}],
    bio_registry:[{code:'glucose',name:'Glucose',aliases:[],canonical_unit:'mg/dL'}],
    sharing_consents:[{client_id:id,granted:true}],
  };
  page.on('pageerror',error=>failures.push(error.message));
  await context.route(publicBackend.url+'/**',async route=>{
    const request=route.request();
    const path=new URL(request.url()).pathname;
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({status,json,headers});
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(path==='/auth/v1/token')return reply({access_token:[encode({alg:'HS256'}),encode({sub:id,exp:2000000000,aal:'aal1'}),'fixture'].join('.'),
      refresh_token:'synthetic',expires_in:3600,user});
    if(path==='/auth/v1/user')return reply(user);
    if(path==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(path==='/rest/v1/profiles')return reply({id,display_name:'Synthetic Tester',active:true,role:'client'});
    if(path==='/rest/v1/rpc/beta_entry_status')return reply({classification:'private_beta',adult_confirmed:adultConfirmed,
      release_enabled:true,eligible:adultConfirmed&&Boolean(agreement.accepted_at)});
    if(path==='/rest/v1/rpc/beta_confirm_adult'){
      assert.deepEqual(request.postDataJSON(),{affirmed:true});adultConfirmed=true;return reply(null);
    }
    if(path==='/rest/v1/rpc/beta_feature_access')return reply(true);
    if(path==='/rest/v1/rpc/beta_submit_feedback'){
      assert.equal(request.postDataJSON().detail_value,'Synthetic mobile feedback.');
      assert.equal(request.postDataJSON().platform_value,'web');
      return reply('mobile-feedback');
    }
    if(path==='/rest/v1/rpc/agreement_catalog')return reply([agreement]);
    if(path==='/rest/v1/rpc/accept_client_agreement'){
      assert.deepEqual(request.postDataJSON(),{agreement:agreement.id,expected_hash:agreement.document_sha256,affirmed:true});
      agreement.accepted_at='2026-01-01T00:00:00Z';
      return reply(null);
    }
    if(path.includes('/rpc/'))return reply([]);
    if(path.includes('/storage/'))return reply([]);
    const table=path.split('/').at(-1);
    if(request.method()==='POST'||request.method()==='PATCH'){
      const body=request.postDataJSON();
      writes.push({table,body});
      if(request.method()==='PATCH'){
        const updated={...tables[table]?.[0],...body};
        tables[table]=[updated];
        return reply([updated]);
      }
      const row={id:`synthetic-${writes.length}`,created_at:'2026-01-01T00:00:00Z',...body};
      (tables[table]??=[]).push(row);
      return reply(request.headers().accept?.includes('object+json')?row:[row],201);
    }
    return reply(tables[table]??[]);
  });
  await context.route(publicBackend.portal+'/api/intelligence',async route=>{
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const data=route.request().postDataJSON();
    assert.equal(data.clientId,id);
    tables.guide_turns=[{id:'fixture-turn',message:data.message,response:{interpretation:'Synthetic guidance only.'}}];
    return route.fulfill({json:{response:tables.guide_turns[0].response},headers});
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const title=name=>page.getByRole('heading',{name,exact:true});
  const tab=async(name,path)=>{
    const link=page.getByRole('tab',{name,exact:true});
    if(await link.count())await link.click();
    else await page.locator(`a[href="/${path}"]`).first().click();
  };
  await page.goto(origin);
  await title('Client sign-in').waitFor();
  await page.getByLabel('Email',{exact:true}).fill('mobile-fixture@example.test');
  await page.getByLabel('Password',{exact:true}).fill('synthetic-password');
  await button('Sign in').click();
  await title('Review required agreements').waitFor();
  await page.getByRole('checkbox',{name:/at least 18/}).click();
  await button('Confirm adult eligibility').click();
  await button('Confirm adult eligibility').waitFor({state:'detached'});
  await button('Read full agreement').click();
  await page.getByText('Synthetic mobile agreement body.').waitFor();
  assert.equal(await button('Accept this agreement').getAttribute('aria-disabled'),'true');
  await page.getByRole('checkbox',{name:/voluntarily accept/}).click();
  await button('Accept this agreement').click();
  await page.getByText('Synthetic Tester',{exact:false}).first().waitFor();
  await tab('GUIDE','guide');
  await button('New conversation').click();
  await page.getByLabel('Ask GUIDE').fill('Explain a synthetic goal');
  await button('Send to GUIDE').click();
  await page.getByText('Synthetic guidance only.',{exact:false}).waitFor();
  await tab('Track','track');
  await button('Laboratory records').click();
  await page.getByLabel('Result',{exact:true}).fill('94');
  await button('Review result').click();
  await button('Confirm and save result').click();
  await page.waitForFunction(()=>document.body.textContent.includes('Saved.'));
  assert.equal(writes.find(write=>write.table==='bio_observations').body.canonical_value,94);
  await tab('Track','track');
  await button('Food and hydration').click();
  await page.getByLabel('Food, meal or drink').fill('Synthetic meal');
  await page.getByLabel('Protein (g)',{exact:true}).fill('20');
  await button('Log entry').click();
  await page.getByText('Synthetic meal · breakfast · 0 kcal').waitFor();
  assert.equal(writes.find(write=>write.table==='fuel_entries').body.protein_g,20);
  await tab('Profile','account');
  await page.getByLabel('Feedback text').fill('Synthetic mobile feedback.');
  await button('Send feedback').click();
  await page.getByText('Feedback received.').waitFor();
  const [receipt]=await Promise.all([
    page.waitForEvent('download'),
    button('Download accepted agreement').click(),
  ]);
  assert.equal(receipt.suggestedFilename(),'AXIOM-mobile_consent-v1.txt');
  await button('Revoke Profile and shared goals').click();
  await button('Allow Profile and shared goals').waitFor();
  const [dataExport]=await Promise.all([
    page.waitForEvent('download'),
    button('Download client records').click(),
  ]);
  assert.equal(dataExport.suggestedFilename(),'AXIOM-client-records.json');
  await button('Sign out').click();
  await title('Client sign-in').waitFor();
  assert.deepEqual(failures,[]);
  console.log('Mobile Chromium preview passed: sign-in, agreement review and download, navigation, GUIDE, BIO confirmation, FUEL entry, consent revocation and sign-out.');
} finally {
  await browser?.close();
  server.kill();
}
