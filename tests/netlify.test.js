import test from 'node:test';
import assert from 'node:assert/strict';
import waitlist from '../netlify/functions/waitlist.js';

function request(forwardedAddress = '203.0.113.50') {
  return new Request('https://potup.example/api/waitlist', {
    method: 'POST',
    headers: {
      'content-type': 'application/json', origin: 'https://potup.example',
      'x-forwarded-for': forwardedAddress,
      'x-nf-client-connection-ip': forwardedAddress,
    },
    body: '{}',
  });
}

test('Netlify visitors have separate quotas and spoofed headers cannot reset one', async () => {
  for (let i = 0; i < 10; i++) {
    assert.equal((await waitlist(request(), { ip: '198.51.100.1' })).status, 400);
  }
  const limited = await waitlist(request('203.0.113.99'), { ip: '198.51.100.1' });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('Retry-After')) > 0);
  assert.equal((await waitlist(request(), { ip: '198.51.100.2' })).status, 400);
});

test('missing platform identity does not fall back to a supplied header', async () => {
  assert.equal((await waitlist(request(), {})).status, 503);
});
