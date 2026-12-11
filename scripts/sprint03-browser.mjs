import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'https://axiom-one-sable-nine.vercel.app';
const local = process.env.AXIOM_LOCAL;
const browser = await chromium.launch({ executablePath: process.env.AXIOM_CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const clientId = '10000000-0000-4000-8000-000000000001';
const consultantId = '10000000-0000-4000-8000-000000000002';
const seed = {
  enrollment_requests: [], goals: [],
  sharing_consents: [{ client_id: clientId, granted: true }],
  protocol_entries: [{ id: 'protocol-1', client_id: clientId, title: 'Synthetic routine', documentation: 'Agreed test plan' }],
  client_assignments: [{ client_id: clientId, consultant_id: consultantId, active: true }],
};
const rows = structuredClone(seed);
const replies = {
  'access-control-allow-origin': origin,
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
};
const consoleErrors = [];
const photos = new Map();
let priorityAt = '2026-12-09T00:00:00.000001Z';

async function session(staff) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => consoleErrors.push(error.message));
  if (local) await context.route(origin + '/**', async route => {
    const target = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: local + target.pathname + target.search }) });
  });

  await context.route(/\/(auth|rest|storage)\/v1\//, async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const reply = (json, status = 200) => route.fulfill({ status, headers: replies, json });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: replies });
    const id = staff ? consultantId : clientId;
    const user = { id, aud: 'authenticated', email_confirmed_at: '2026-12-09T00:00:00Z', app_metadata: {}, user_metadata: {} };
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    if (path === '/auth/v1/user') return reply(user);
    if (path === '/auth/v1/token') return reply({
      access_token: [encode({ alg: 'HS256' }), encode({ aal: staff ? 'aal2' : 'aal1', amr: [], exp: 2000000000 }), 'fixture'].join('.'),
      refresh_token: 'fixture-refresh', expires_in: 3600, user,
    });
    if (path === '/rest/v1/profiles') {
      return reply(url.searchParams.has('role') ? [{ id: clientId, display_name: 'Synthetic Client' }] :
        [{ id, display_name: staff ? 'Synthetic Consultant' : 'Synthetic Client', active: true, role: staff ? 'consultant' : 'client' }]);
    }
    if (path === '/rest/v1/rpc/client_review_priorities') {
      return reply(!rows.client_intelligence_consents?.[0]?.granted || !rows.weekly_checkins?.length || rows.consultant_reviews?.[0]?.reviewed_through >= priorityAt ? [] : [{
        client_id: clientId, display_name: 'Synthetic Client', side_effect_reports: 1,
        checkins: 1, messages: 1, latest_at: priorityAt,
      }]);
    }
    if (path.startsWith('/storage/v1/object/list/')) {
      return reply([...photos.keys()].map(name => ({ id: name, name: name.split('/').at(-1) })));
    }
    const photoBucketPath = '/storage/v1/object/client-progress-private';
    if (path.startsWith(photoBucketPath + '/') && req.method() === 'POST') {
      const body = req.postDataBuffer();
      const jpegStart = body.indexOf(Buffer.from([0xff, 0xd8]));
      const jpegEnd = body.lastIndexOf(Buffer.from([0xff, 0xd9]));
      assert(jpegStart >= 0 && jpegEnd > jpegStart, 'Upload should contain a re-encoded JPEG');
      photos.set(path.slice(photoBucketPath.length + 1), body.subarray(jpegStart, jpegEnd + 2));
      return reply({ Key: path.slice(photoBucketPath.length + 1) });
    }
    const downloadPath = path.includes('/authenticated/') ? '/storage/v1/object/authenticated/client-progress-private/' : photoBucketPath + '/';
    if (path.startsWith(downloadPath) && req.method() === 'GET') {
      return route.fulfill({ status: 200, headers: replies, contentType: 'image/jpeg', body: photos.get(path.slice(downloadPath.length)) });
    }
    if (path === photoBucketPath && req.method() === 'DELETE') {
      const names = req.postDataJSON().prefixes;
      for (const name of names) photos.delete(name);
      return reply(names.map(name => ({ name })));
    }
    const model = path.split('/').at(-1);
    rows[model] ??= [];
    const accepted = row => [...url.searchParams].every(([key, value]) =>
      value.startsWith('eq.') ? String(row[key]) === value.slice(3)
        : value.startsWith('lt.') ? String(row[key]) < value.slice(3) : true);
    if (req.method() === 'POST') {
      const data = req.postDataJSON();
      rows[model].unshift({ id: model + '-' + rows[model].length, consultant_id: consultantId, sender_id: id,
        submitted_at: '2026-12-09T00:00:00Z', sent_at: '2026-12-09T00:00:00Z', status: 'proposed', ...data });
      return route.fulfill({ status: 201, headers: replies });
    }
    if (req.method() === 'PATCH') {
      const matching = rows[model].filter(accepted);
      for (const row of matching) Object.assign(row, req.postDataJSON());
      return reply(matching[0] ?? {});
    }
    return reply(rows[model].filter(accepted));
  });

  const response = await page.goto(origin);
  assert.equal(response.status(), 200);
  await page.getByText('DEVELOPMENT PORTAL · v0.4.2').waitFor();
  await page.getByLabel('Email', { exact: true }).fill('synthetic@example.test');
  await page.getByLabel('Password', { exact: true }).fill('SyntheticTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: staff ? 'Welcome, Synthetic Consultant' : 'Welcome, Synthetic Client' }).waitFor();
  return { page, context };
}

const client = await session(false);
const page = client.page;
async function open(name) {
  console.log(`Checking ${name}`);
  await page.getByRole('navigation', { name: 'Client intelligence' }).getByRole('button', { name, exact: true }).click();
}
const fill = (label, value) => page.getByLabel(label, { exact: true }).fill(value);
const button = name => page.getByRole('button', { name, exact: true }).click();
const save = async (name = 'Save entry') => {
  await button(name);
  await page.getByText('Saved.', { exact: true }).waitFor();
};
try {
  await open('Profile');
  await fill('Preferred name', 'Synthetic Name');
  await fill('Accessibility needs', 'Large text');
  await save();

  await open('Intake');
  for (const prompt of ['What would you like to work on first?', 'What does a typical day look like?',
    'What makes your priorities difficult to work on?', 'What support or accommodations would help?']) {
    await fill(prompt, 'Synthetic answer');
    await button('Continue');
  }
  await save('Submit intake');

  await open('Optimization');
  const ratingFields = page.locator('section').filter({ has: page.getByRole('heading', { name: 'AXIOM Optimization Profile' }) })
    .last().locator('select');
  assert.equal(await ratingFields.count(), 12);
  for (const field of await ratingFields.all()) await field.selectOption('3');
  await save('Save optimization profile');
  await page.getByText('Self-rating average 3.0 / 5').waitFor();

  await open('VECTOR');
  await fill('Goal', 'Synthetic goal');
  await fill('How will you measure success?', 'Synthetic metric');
  await save();
  await page.getByLabel('Status', { exact: true }).selectOption('active');
  await page.waitForFunction(() => document.querySelector('[aria-label=Status]')?.value === 'active');

  await open('PROTOCOL');
  await page.getByText('Adherence and outcomes', { exact: true }).click();
  await page.getByLabel('Adherence', { exact: true }).selectOption('partial');
  await fill('Side effects or concerns', 'Synthetic side effect');
  await fill('What did you observe?', 'Synthetic outcome');
  await save();

  await open('Measurements');
  await fill('Weight (kg)', '70');
  await save();

  await open('Private photos');
  await page.getByText('No photos yet.').waitFor();
  await page.getByLabel('Progress image').setInputFiles({
    name: 'synthetic.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMw7igHAAIkATPrnQvHAAAAAElFTkSuQmCC', 'base64'),
  });
  await button('Upload private photo');
  await page.getByText('Photo uploaded.').waitFor().catch(async error => {
    console.error(await page.getByRole('alert').allTextContents());
    throw error;
  });
  await page.getByRole('button', { name: /^View photo from/ }).click();
  await page.getByRole('img', { name: /^Progress photo from/ }).waitFor();
  page.once('dialog', dialog => dialog.accept());
  await button('Remove photo');
  await page.getByText('Photo removed.').waitFor();

  await open('Daily wellness');
  await fill('Sleep (hours)', '7');
  await fill('Energy (1 low to 5 high)', '3');
  await fill('Mood (1 low to 5 high)', '3');
  await fill('Stress (1 low to 5 high)', '2');
  await save();

  await open('Weekly check-ins');
  await fill('What went well?', 'Synthetic win');
  await fill('What was difficult?', 'Synthetic challenge');
  await fill('What will you try next?', 'Synthetic next step');
  await save();

  const consultant = await session(true);
  const staff = consultant.page;
  await staff.getByText('No new activity to review.').waitFor();
  await staff.getByRole('button', { name: 'Open client dashboard' }).click();
  await staff.getByText('This client has not shared their client intelligence records.').waitFor();
  assert.equal(await staff.getByText('Synthetic next step').count(), 0);

  await button('Allow client intelligence sharing');
  await page.getByText('Client intelligence sharing allowed.').waitFor();
  await staff.evaluate(() => window.dispatchEvent(new Event('focus')));
  await staff.getByText('Synthetic next step').waitFor();

  await open('Messages');
  await fill('Message', 'Synthetic thread message');
  await button('Send message');
  await page.getByText('Synthetic thread message').waitFor();

  await open('Overview');
  await page.getByText('Synthetic next step').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await staff.getByRole('button', { name: 'View check-ins (1)' }).click();
  await staff.getByRole('heading', { name: 'Weekly check-ins' }).waitFor();
  await staff.getByText('Synthetic next step').waitFor();
  await staff.getByRole('button', { name: 'View messages (1)' }).click();
  await staff.getByText('Synthetic thread message').waitFor();
  await staff.getByRole('button', { name: 'View side-effect reports (1)' }).click();
  await staff.getByRole('heading', { name: 'AXIOM//PROTOCOL' }).waitFor();
  await consultant.page.getByRole('heading', { name: 'Synthetic Client · Client dashboard' }).waitFor();
  assert.equal(await consultant.page.getByRole('button', { name: 'Private photos' }).count(), 0);
  await consultant.page.getByRole('button', { name: 'PROTOCOL', exact: true }).click();
  await consultant.page.getByLabel('Intervention title').fill('Synthetic staff plan');
  await consultant.page.getByLabel('Document an existing agreed plan').fill('Synthetic documentation');
  await consultant.page.getByRole('button', { name: 'Save entry', exact: true }).click();
  await consultant.page.getByText('Saved.', { exact: true }).waitFor();
  await staff.getByRole('button', { name: 'Overview', exact: true }).click();
  await staff.getByText('Synthetic next step').waitFor();
  await button('Revoke client intelligence sharing');
  await page.getByText('Client intelligence sharing revoked.').waitFor();
  await staff.evaluate(() => window.dispatchEvent(new Event('focus')));
  await staff.getByText('This client has not shared their client intelligence records.').waitFor();
  await staff.getByText('Synthetic next step').waitFor({ state: 'hidden' });
  await staff.getByText('No new activity to review.').waitFor();

  await button('Allow client intelligence sharing');
  await page.getByText('Client intelligence sharing allowed.').waitFor();
  await staff.evaluate(() => window.dispatchEvent(new Event('focus')));
  staff.once('dialog', dialog => dialog.dismiss());
  await staff.getByRole('button', { name: 'Mark reviewed' }).click();
  assert.equal(rows.consultant_reviews?.length ?? 0, 0);
  const firstActivity = priorityAt;
  staff.once('dialog', async dialog => {
    priorityAt = '2026-12-09T00:00:00.000002Z';
    await dialog.accept();
  });
  await staff.getByRole('button', { name: 'Mark reviewed' }).click();
  await staff.getByText('Marked reviewed.', { exact: true }).waitFor();
  assert.equal(rows.consultant_reviews[0].reviewed_through, firstActivity);

  staff.once('dialog', dialog => dialog.accept());
  await staff.getByRole('button', { name: 'Mark reviewed' }).click();
  await staff.getByText('No new activity to review.').waitFor();
  assert.equal(rows.consultant_reviews[0].reviewed_through, priorityAt);

  assert.deepEqual(consoleErrors, []);
  console.log('Sprint 03 responsive client and consultant browser flows passed.');
  await consultant.context.close();
} finally {
  await client.context.close();
  await browser.close();
}
