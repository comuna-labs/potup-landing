import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createServer } from '../server.js';

// Exercise the actual async listener without needing to bind a network port.
async function request(server, url, { method = 'GET', body } = {}) {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  Object.assign(req, {
    url, method, socket: { remoteAddress: '127.0.0.1' },
    headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
  });
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(body) { this.body = body?.toString(); },
  };
  await server.listeners('request')[0](req, response);
  return response;
}

test('malformed URLs return 400 and subsequent requests still work', async () => {
  const server = createServer();
  assert.equal((await request(server, '//[')).status, 400);
  const response = await request(server, '/');
  assert.equal(response.status, 200);
  assert.match(response.body, /<html/);
});

test('Node adapter preserves the origin and delivers signups to shared handler', async () => {
  const writes = [];
  const server = createServer({ append: async data => writes.push(data), rateLimits: new Map() });
  const response = await request(server, '/api/waitlist', {
    method: 'POST', body: { name: 'Mei Tan', telegram: 'mei_runs', consent: true },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true });
  assert.equal(writes.length, 1);
});
