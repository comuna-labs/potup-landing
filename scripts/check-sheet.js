import { google } from 'googleapis';
import { appendSignup } from '../waitlist.js';

process.loadEnvFile('.env.local');
const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
const auth = new google.auth.JWT({ email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, key: process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n'), scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
const sheets = google.sheets({ version: 'v4', auth });
const requestId = crypto.randomUUID();
let range;
try {
  const result = await appendSignup({ name: 'POTUP CONNECTION TEST', email: 'potup-connection-test@example.com', telegram: '@potup_connection_test', requestId });
  range = result.data.updates.updatedRange;
  const saved = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  if (saved.data.values?.[0]?.[5] !== requestId || saved.data.values?.[0]?.[1] !== 'potup-connection-test@example.com') throw new Error('Saved row could not be verified.');
  console.log('Verified a signup write and read through the production Sheets adapter.');
  await sheets.spreadsheets.values.clear({ spreadsheetId, range });
  range = undefined;
  console.log('The synthetic test entry was cleared. No participant entries were added or changed.');
} catch (error) {
  console.error(`Connection check failed (${error.response?.status || error.code || 'unknown'}).`);
  if (range) console.error(`A synthetic test entry may remain at ${range}.`);
  process.exitCode = 1;
}
