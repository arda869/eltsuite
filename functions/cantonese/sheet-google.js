// Google Sheets, asked as the account our functions run as. It reaches only the sheets somebody has shared with that
// account, and sheet.js only ever asks for the one the owner linked. No key is kept anywhere.
// Access with the Sheets scope: https://docs.cloud.google.com/run/docs/securing/service-identity (`scopes` on the metadata server).
import { say } from './owner.js';

const METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default', SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const own = { headers: { 'Metadata-Flavor': 'Google' } }, within = ms => ({ signal: AbortSignal.timeout(ms) });

let kept = null;
async function token(fetchImpl) {
  if (fetchImpl === globalThis.fetch && kept?.until > Date.now() + 60e3) return kept.value;
  const r = await fetchImpl(`${METADATA}/token?scopes=${encodeURIComponent(SCOPE)}`, { ...own, ...within(8000) }), body = r.ok ? await r.json() : null;
  if (!body?.access_token) throw say('unavailable', 'We couldn’t sign in to Google Sheets just now. Try again in a moment.', 'access');
  if (fetchImpl === globalThis.fetch) kept = { value: body.access_token, until: Date.now() + Number(body.expires_in ?? 0) * 1000 };
  return body.access_token;
}
/** The address the owner shares the sheet with. */
export async function serviceEmail(fetchImpl = globalThis.fetch) {
  const r = await fetchImpl(`${METADATA}/email`, { ...own, ...within(8000) }), email = r.ok ? (await r.text()).trim() : '';
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw say('unavailable', 'We couldn’t find the address to share with. Try again in a moment.');
  return email;
}

/** What went wrong, in our own words, and `sure` when Google certainly wrote nothing. */
function refused(status, body) {
  const error = body?.error ?? {}, text = String(error.message ?? ''), reasons = JSON.stringify(error.details ?? '');
  const make = (code, message, why) => Object.assign(say(code, message, why), { sure: status < 500, status });
  if (status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(reasons + text) || status === 403 && /has not been used in project|is disabled/.test(text)) return make('failed-precondition', 'The Google Sheets API isn’t switched on yet. Switch it on in the Google Cloud console, wait a few minutes, then try again.', 'not-set-up');
  if (status === 403) return make('permission-denied', 'We can’t open this sheet. Share it with our address as Editor, then try again.', 'access');
  if (status === 404) return make('not-found', 'We can’t find this sheet. Check the link, and that the sheet hasn’t been deleted.', 'access');
  if (status === 429) return make('resource-exhausted', 'Google Sheets is busy. Wait a minute, then try again.', 'busy');
  if (/not supported for this document/i.test(text)) return make('failed-precondition', 'This is an Excel file in Google Drive. Open it, choose File, then Save as Google Sheets, and use the new link.', 'access');
  if (/protected/i.test(text)) return make('failed-precondition', 'Part of this sheet is protected, so we couldn’t write in it. Let our address edit it, or take the protection off.', 'protected');
  if (/above the limit|cells? (?:in|limit)/i.test(text)) return make('failed-precondition', 'This sheet is as full as Google allows. Your practice is safe in ELT Suite.', 'full');
  return make('unavailable', 'Google Sheets didn’t answer properly. Nothing is lost. Try again in a moment.');
}
export async function sheets(fetchImpl, path, { method = 'GET', body, timeout = 30000 } = {}) {
  let r;
  const key = await token(fetchImpl);
  try { r = await fetchImpl(`${SHEETS}/${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), ...within(timeout) }); }
  catch { throw Object.assign(say('unavailable', 'We couldn’t reach Google Sheets. Nothing is lost. Try again in a moment.'), { sure: false }); }
  let got = {};
  try { got = await r.json(); } catch { if (r.ok) throw Object.assign(say('unavailable', 'Google Sheets didn’t answer properly. Nothing is lost. Try again in a moment.'), { sure: false }); }
  if (!r.ok) throw refused(r.status, got);
  return got;
}
const quoted = title => encodeURIComponent(`'${String(title).replace(/'/g, "''")}'`);
/** What the file holds: its name, its tabs, and the marks we left on them. */
export const fileOf = (f, id) => sheets(f, `${id}?fields=${encodeURIComponent('properties.title,developerMetadata(metadataId,metadataKey,metadataValue),sheets(properties(sheetId,title,index,gridProperties),developerMetadata(metadataId,metadataKey,metadataValue))')}`);
/** Every cell of a tab: as it shows, or as it was entered (a formula as its words, a date as its number). */
export const cellsOf = async (f, id, title, entered = false) => (await sheets(f, `${id}/values/${quoted(title)}?majorDimension=ROWS&valueRenderOption=${entered ? 'FORMULA&dateTimeRenderOption=SERIAL_NUMBER' : 'FORMATTED_VALUE'}`)).values ?? [];
export const topOf = async (f, id, title, rows = 6) => (await sheets(f, `${id}/values/${quoted(title)}!1:${rows}?valueRenderOption=FORMATTED_VALUE`)).values ?? [];
/** Whether we may write: asks to change nothing at all, which only an Editor may ask. */
export async function mayWrite(f, id) {
  try { await sheets(f, `${id}/values:batchUpdate`, { method: 'POST', body: { valueInputOption: 'RAW', data: [] } }); return true; }
  catch (e) { if (e?.status === 403) return false; if (e?.status === 400) return true; throw e; }
}
/** Everything in `requests` is done, or nothing is. */
export const change = (f, id, requests, more = {}) => sheets(f, `${id}:batchUpdate`, { method: 'POST', body: { requests, ...more }, timeout: 60000 });
export const quotedRange = (title, column) => { let c = '', n = column + 1; while (n) { c = String.fromCharCode(65 + (n - 1) % 26) + c; n = Math.floor((n - 1) / 26); } return `'${String(title).replace(/'/g, "''")}'!${c}:${c}`; };
