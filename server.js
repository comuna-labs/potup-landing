import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleWaitlist } from './waitlist.js';
import { files, landingMetadata } from './site.js';

try { process.loadEnvFile('.env.local'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
export function createServer(waitlistOptions = {}) { return http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400);
    res.end('Invalid request URL.');
    return;
  }
  const path = url.pathname;
  if (path === '/api/waitlist') {
    try {
      const request = new Request(url, {
        method: req.method, headers: req.headers,
        ...(!['GET', 'HEAD'].includes(req.method) ? { body: req, duplex: 'half' } : {}),
      });
      const response = await handleWaitlist(request, { ...waitlistOptions, clientAddress: req.socket.remoteAddress });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(500);
      res.end('The form could not be sent. Please try again.');
    }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
  const file = path === '/' ? 'index.html' : path.slice(1);
  const found = files.has(file);
  try {
    let body = await readFile(resolve(root, found ? file : '404.html'));
    if (found && file === 'index.html') body = landingMetadata(body.toString('utf8'), process.env.PUBLIC_SITE_URL || (process.env.NODE_ENV === 'production' ? 'https://potup.comunalabs.com' : undefined));
    res.writeHead(found ? 200 : 404, { 'Content-Type': types[extname(found ? file : '404.html')], 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(500);
    res.end('The page could not load. Please try again.');
  }
}); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer().listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => console.log(`Potup preview: http://localhost:${process.env.PORT || 3000}`));
}
