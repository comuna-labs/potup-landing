import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { google } from 'googleapis';

const source = parseEnv(await readFile(new URL('../../landing-pad/.env.local', import.meta.url), 'utf8'));
const email = source.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const key = source.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n');
if (!email || !key) throw new Error('The landing-pad service account is not configured.');
const auth = new google.auth.JWT({ email, key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
const sheets = google.sheets({ version: 'v4', auth });

const supplied = process.argv[2];
const spreadsheetId = supplied?.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)?.[1] || supplied;
if (!spreadsheetId || !/^[a-zA-Z0-9_-]+$/.test(spreadsheetId)) throw new Error('Pass the Potup spreadsheet URL or ID.');
try {
  const existing = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties,properties.title,spreadsheetUrl' });
  const tab = existing.data.sheets.find(sheet => sheet.properties.title === 'Potup Waitlist');
  if (!tab) await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: 'Potup Waitlist', gridProperties: { frozenRowCount: 1 } } } }] } });
  const headers = ['Name', 'Email', 'Telegram', 'Submitted at', 'Consent', 'Request ID'];
  const currentHeaders = await sheets.spreadsheets.values.get({ spreadsheetId, range: "'Potup Waitlist'!A1:F1" });
  if (!currentHeaders.data.values?.length) {
    await sheets.spreadsheets.values.update({ spreadsheetId, range: "'Potup Waitlist'!A1:F1", valueInputOption: 'RAW', requestBody: { values: [headers] } });
  } else if (JSON.stringify(currentHeaders.data.values[0]) !== JSON.stringify(headers)) {
    throw new Error('The existing Potup Waitlist tab has different headers. No existing data was changed.');
  }
  await writeFile(new URL('../.env.local', import.meta.url), [
    `GOOGLE_SHEETS_SPREADSHEET_ID=${spreadsheetId}`,
    'GOOGLE_SHEETS_WAITLIST_TAB="Potup Waitlist"',
    `GOOGLE_SERVICE_ACCOUNT_EMAIL=${email}`,
    `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY=${JSON.stringify(key)}`,
    '',
  ].join('\n'), { mode: 0o600 });
  console.log(`Connected Potup spreadsheet: https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`);
  console.log('Credentials saved to ignored .env.local. No waitlist entries were written.');
} catch (error) {
  // Do not print Google request objects; they may include credentials.
  console.error(`Sheet setup failed (${error.response?.status || error.code || 'unknown'}): ${error.response?.data?.error?.message || error.message || 'Check Google API permissions.'}`);
  process.exitCode = 1;
}
