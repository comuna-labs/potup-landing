import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSignup, handleWaitlist, saveSignupOnce } from '../waitlist.js';

const signup = { name: '  Mei   Tan  ', email: '  mei@example.com  ', telegram: 'mei_runs', consent: true };

test('normalises contact details and preserves international names', () => {
  const result = validateSignup(signup);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { name: 'Mei Tan', email: 'mei@example.com', telegram: '@mei_runs', consent: true });
  assert.equal(validateSignup({ ...signup, name: '陈 美玲' }).data.name, '陈 美玲');
});

test('rejects invalid contact details and missing consent', () => {
  for (const input of [null, [], {}, { name: '', email: 'invalid', telegram: '@no', consent: false }]) {
    assert.ok(Object.keys(validateSignup(input).errors).length);
  }
  assert.ok(validateSignup({ ...signup, email: 'mei@' }).errors.email);
  assert.ok(validateSignup({ ...signup, telegram: 'https://t.me/mei_runs' }).errors.telegram);
  assert.ok(validateSignup({ ...signup, consent: 'yes' }).errors.consent);
});

async function request(body, options = {}) {
  const req = new Request('http://localhost:3000/api/waitlist', {
    method: options.method || 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', ...options.headers },
    ...(options.method === 'GET' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const response = await handleWaitlist(req, {
    clientAddress: options.clientAddress || '127.0.0.1',
    append: options.append || (async () => {}), rateLimits: options.rateLimits || new Map(),
  });
  const res = { status: response.status, body: await response.json(), headers: {
    'Cache-Control': response.headers.get('Cache-Control'), 'Retry-After': response.headers.get('Retry-After'),
  } };
  return res;
}

test('valid submissions reach storage only after normalisation and validation', async () => {
  const writes = [];
  const res = await request(signup, { append: async row => writes.push(row) });
  assert.equal(res.status, 200);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].email, 'mei@example.com');
  assert.equal(writes[0].telegram, '@mei_runs');
  assert.match(writes[0].requestId, /^[a-f\d-]+$/);
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('invalid, oversized, cross-origin and honeypot submissions do not write', async () => {
  let writes = 0;
  const append = async () => { writes++; };
  assert.equal((await request({}, { append })).status, 400);
  assert.equal((await request('{broken', { append })).status, 400);
  assert.equal((await request({ ...signup, name: 'a'.repeat(5000) }, { append })).status, 413);
  assert.equal((await request(signup, { append, headers: { origin: 'https://example.com' } })).status, 403);
  assert.equal((await request(signup, { append, method: 'GET' })).status, 405);
  assert.equal((await request({ ...signup, website: 'spam' }, { append })).status, 200);
  assert.equal(writes, 0);
});

test('unconfigured and failed storage never return signup success', async () => {
  const absent = await request(signup, { append: async () => { const error = new Error(); error.code = 'NOT_CONFIGURED'; throw error; } });
  assert.equal(absent.status, 503);
  assert.equal(absent.body.ok, undefined);
  const failed = await request(signup, { append: async () => { throw new Error('network'); } });
  assert.equal(failed.status, 502);
  assert.equal(failed.body.ok, undefined);
});

test('rate limits repeated attempts before another storage write', async () => {
  const rateLimits = new Map();
  for (let n = 0; n < 10; n++) assert.equal((await request({}, { rateLimits })).status, 400);
  let writes = 0;
  const res = await request(signup, { rateLimits, append: async () => writes++ });
  assert.equal(res.status, 429);
  assert.equal(writes, 0);
  assert.ok(Number(res.headers['Retry-After']) > 0);
});


test('email is optional but a supplied email must be valid', () => {
  for (const email of [undefined, '', '   ']) {
    const result = validateSignup({ ...signup, email });
    assert.deepEqual(result.errors, {});
    assert.equal(result.data.email, '');
  }
  for (const email of ['invalid', 'mei@', '@example.com', 'mei@example', 'mei tan@example.com', 'mei@@example.com', 'a'.repeat(243) + '@example.com', 123]) {
    assert.ok(validateSignup({ ...signup, email }).errors.email);
  }
});

test('concurrent retries and retries after a lost write response save one row', async () => {
  const rows = [];
  let loseResponse = true;
  const values = {
    get: async () => ({ data: { values: rows.map(row => [row[5]]) } }),
    append: async ({ requestBody }) => {
      rows.push(...requestBody.values);
      if (loseResponse) { loseResponse = false; throw new Error('response lost after save'); }
      return { data: {} };
    },
  };
  const options = { values, spreadsheetId: 'test', tab: 'Waitlist' };
  const data = { ...validateSignup(signup).data, requestId: 'persistent-request-123' };
  await assert.rejects(saveSignupOnce(data, options));
  await Promise.all([saveSignupOnce(data, options), saveSignupOnce(data, options)]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1], 'mei@example.com');
  await saveSignupOnce({ ...data, requestId: 'different-request-456' }, options);
  assert.equal(rows.length, 2);
});
