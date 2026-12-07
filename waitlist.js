import { google } from 'googleapis';

const attempts = new Map();
const windowMs = 15 * 60 * 1000;
const json = (status, body, headers = {}) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', ...headers },
});

export function validateSignup(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { errors: { form: 'Check your details and try again.' } };
  const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/gu, ' ') : '';
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  const telegram = typeof input.telegram === 'string' ? input.telegram.trim().replace(/^@/, '') : '';
  const errors = {};
  if (!name || name.length > 100 || /[\p{Cc}\p{Cf}]/u.test(name)) errors.name = 'Enter your name, using up to 100 characters.';
  if ((input.email != null && typeof input.email !== 'string') || (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)))) errors.email = 'Enter a valid email address, such as you@example.com.';
  if (!/^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(telegram)) errors.telegram = 'Enter your Telegram username, using 5 to 32 letters, numbers, or underscores.';
  if (input.consent !== true) errors.consent = 'Please agree to being contacted about Potup’s launch.';
  return { errors, data: { name, email, telegram: `@${telegram}`, consent: true } };
}

export async function appendSignup(data, env = process.env) {
  const spreadsheetId = env.GOOGLE_SHEETS_SPREADSHEET_ID;
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!spreadsheetId || !email || !key) { const error = new Error('not_configured'); error.code = 'NOT_CONFIGURED'; throw error; }
  const auth = new google.auth.JWT({ email, key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const sheets = google.sheets({ version: 'v4', auth });
  const tab = (env.GOOGLE_SHEETS_WAITLIST_TAB || 'Potup Waitlist').replace(/'/g, "''");
  return saveSignupOnce(data, { values: sheets.spreadsheets.values, spreadsheetId, tab });
}

// Serialise read/write operations within each process. This queue does not
// prevent duplicate writes across concurrent Netlify function instances.
let writeQueue = Promise.resolve();
export function saveSignupOnce(data, { values, spreadsheetId, tab }) {
  const operation = writeQueue.then(async () => {
    const existing = await values.get({ spreadsheetId, range: `'${tab}'!F2:F` }, { timeout: 12000, retry: false });
    if (existing.data.values?.some(row => row[0] === data.requestId)) return { duplicate: true };
    return values.append({
      spreadsheetId,
      range: `'${tab}'!A:F`,
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [[data.name, data.email, data.telegram, new Date().toISOString(), 'Launch contact consent v2', data.requestId]] },
    }, { timeout: 12000, retry: false });
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export async function handleWaitlist(req, { clientAddress, append = appendSignup, rateLimits = attempts } = {}) {
  if (req.method !== 'POST') { return json(405, { error: 'Please use the signup form.' }, { Allow: 'POST' }); }
  if (req.headers.get('origin')) {
    let originHost;
    try { originHost = new URL(req.headers.get('origin')).host; } catch { return json(403, { error: 'Please submit the form from Potup.' }); }
    if (originHost !== new URL(req.url).host) { return json(403, { error: 'Please submit the form from Potup.' }); }
  }
  if (!req.headers.get('content-type')?.startsWith('application/json')) { return json(415, { error: 'The form could not be sent. Refresh the page and try again.' }); }
  const now = Date.now();
  for (const [key, value] of rateLimits) if (now - value.start > windowMs) rateLimits.delete(key);
  // The transport supplies this value; never resolve it from forwarded headers here.
  if (!clientAddress) return json(503, { error: 'Signups are temporarily unavailable. Please try again later.' });
  const ip = clientAddress;
  const limit = rateLimits.get(ip) || { start: now, count: 0 };
  if (limit.count >= 10) { return json(429, { error: 'Too many attempts. Please try again in 15 minutes.' }, { 'Retry-After': String(Math.ceil((windowMs - (now - limit.start)) / 1000)) }); }
  limit.count++;
  rateLimits.set(ip, limit);
  let input;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.body || []) {
      size += chunk.length;
      if (size > 4096) { return json(413, { error: 'The form is too large. Please shorten your details.' }); }
      chunks.push(chunk);
    }
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { return json(400, { error: 'The form could not be read. Please try again.' }); }
  if (input?.website) { return json(200, { ok: true }); }
  const { data, errors } = validateSignup(input);
  if (Object.keys(errors).length) { return json(400, { error: 'Check the highlighted details.', errors }); }
  data.requestId = typeof input.requestId === 'string' && /^[a-zA-Z0-9-]{16,64}$/.test(input.requestId) ? input.requestId : crypto.randomUUID();
  try {
    await append(data);
    return json(200, { ok: true });
  } catch (error) {
    // Never log contact details, tokens, keys, or raw Google API errors.
    if (error.code === 'NOT_CONFIGURED') { return json(503, { error: 'Signups are temporarily unavailable. Please try again later.' }); }
    else { console.error('Waitlist write failed. Check the Google Sheets connection.'); return json(502, { error: 'We couldn’t confirm your signup. Please try again in a moment.' }); }
  }
}
