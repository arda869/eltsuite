// The voices that speak Cantonese, from the three services there are keys for. Each one makes a sound of one phrase.
// Google's address and Microsoft's aren't counted by trackedFetch, so what they cost is counted here.
import { elevenVoiceOptions } from '../speech/elevenlabs.js';
import { googleAccessToken } from '../ai/google-provider.js';
import { readProviderSecret } from '../ai/provider-secrets.js';
import { regionName } from '../pronunciation/service.js';
import { beginAttempt, settleAttempt } from '../costs/ledger.js';
import { trackedFetch } from '../costs/fetch.js';
import { isHan, pairUp } from './jyutping.js';
import { say } from './owner.js';

export { otherVoice } from './voice-choice.js';

const GOOGLE = 'https://texttospeech.googleapis.com/v1';
const ELEVEN_MODEL = 'eleven_v4'; // the one ElevenLabs lists Cantonese for
const SERVICES = { google: 'Google', elevenlabs: 'ElevenLabs', azure: 'Microsoft' };
const WHO = { MALE: 'Man', FEMALE: 'Woman', Male: 'Man', Female: 'Woman' };
const xml = v => String(v).replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
const missing = e => e?.details?.credentialStatus === 'missing';

/** Runs of characters with their Jyutping, and everything else as plain words. */
function runs(text, jyutping) {
  const { pieces, fits } = pairUp(text, jyutping), out = [];
  for (const p of pieces) { const last = out.at(-1); if (p.han && last?.said) { last.text += p.text; last.said.push(p.syllable); } else out.push({ text: p.text, ...(p.han ? { said: [p.syllable] } : {}) }); }
  return fits ? out : null;
}
export function googleSsml(text, jyutping) {
  const all = runs(text, jyutping);
  return all && `<speak>${all.map(r => (r.said ? `<phoneme alphabet="jyutping" ph="${r.said.join(' ')}">${xml(r.text)}</phoneme>` : xml(r.text))).join('')}</speak>`;
}
/** Microsoft's own alphabet for Cantonese is Jyutping with a space before the tone. */
export function azureSsml(voice, text, jyutping) {
  const all = jyutping ? runs(text, jyutping) : [{ text }];
  return all && `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-HK"><voice name="${xml(voice)}">${all.map(r => (r.said ? `<phoneme alphabet="sapi" ph="${r.said.map(s => s.replace(/([1-6])$/, ' $1')).join(' ')}">${xml(r.text)}</phoneme>` : xml(r.text))).join('')}</voice></speak>`;
}

const need = async (r, service) => {
  if (r.ok) return r;
  const body = await Promise.resolve().then(() => r.text()).catch(() => '');
  if (service === 'Google' && r.status === 403 && /SERVICE_DISABLED|has not been used|is disabled/.test(body)) throw say('failed-precondition', 'Google’s voices need switching on. Switch on the Cloud Text-to-Speech API in the Google Cloud console, then try again in a few minutes.', 'access');
  if (r.status === 401 || r.status === 403) throw say('failed-precondition', `${service} didn’t accept our key for its voices.`, 'access');
  if (r.status === 429) throw say('resource-exhausted', `${service} is busy. Wait a minute, then try again.`, 'busy');
  throw Object.assign(say('unavailable', `${service} couldn’t make this sound just now. Try again, or choose another voice.`), { status: r.status });
};
async function counted({ provider, model, characters }, ask) {
  const attempt = await beginAttempt({ provider, model, ceilingMicroUsd: 20000, metadata: { action: 'spoken_words' } });
  let r;
  try { r = await ask(); } catch (e) { await settleAttempt(attempt, { status: 'failed', failureCode: 'connection' }); throw say('unavailable', 'We couldn’t reach this voice. Check your connection and try again.'); }
  await settleAttempt(attempt, { usage: r.ok ? { textCharacters: characters } : {}, basis: 'estimated_usage', status: r.ok ? 'success' : 'failed', failureCode: r.ok ? null : 'http_' + r.status });
  return r;
}

const within = ms => AbortSignal.timeout(ms);
const json = body => ({ method: 'POST', body: JSON.stringify(body) });
const letters = text => [...text].length;

const services = {
  google: {
    async list({ fetchImpl, token }) {
      const r = await need(await fetchImpl(`${GOOGLE}/voices?languageCode=yue-HK`, { headers: { Authorization: `Bearer ${await token()}` }, signal: within(15000) }), 'Google');
      const all = ((await r.json()).voices ?? []).filter(v => /^yue-HK-[\w-]{1,60}$/.test(v?.name) && /Chirp3-HD|Standard/.test(v.name));
      const plain = v => /Standard/.test(v.name);
      return all.sort((a, b) => plain(a) - plain(b) || a.name.localeCompare(b.name)).map(v => ({ id: `google:${v.name}`, name: v.name.replace(/^yue-HK-(Chirp3-HD-)?/, '').replace('-', ' '), service: 'Google', about: [WHO[v.ssmlGender], plain(v) ? 'older voice' : ''].filter(Boolean).join(' · ') }));
    },
    async speak(voice, { text, jyutping }, { fetchImpl, token }) {
      const key = await token(), model = /Chirp3-HD/.test(voice) ? 'google-chirp3-hd' : 'google-tts-standard';
      const ask = input => counted({ provider: 'google', model, characters: letters(text) }, () => fetchImpl(`${GOOGLE}/text:synthesize`, { ...json({ input, voice: { languageCode: 'yue-HK', name: voice }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 } }), headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: within(40000) }));
      const ssml = googleSsml(text, jyutping);
      let r = ssml ? await ask({ ssml }) : null, read = 'jyutping';
      // A voice that doesn't take Jyutping reads the characters by itself.
      if (!r || r.status === 400) { r = await ask({ text }); read = 'text'; }
      const body = await (await need(r, 'Google')).json();
      return { bytes: Buffer.from(String(body.audioContent ?? ''), 'base64'), spans: null, read };
    },
  },
  elevenlabs: {
    async list({ fetchImpl, readKey }) {
      const all = await elevenVoiceOptions(await readKey('elevenlabs'), { fetchImpl, model: ELEVEN_MODEL });
      return all.map(v => ({ id: v.id, name: v.label.split(' - ')[0], service: 'ElevenLabs', ...(v.nativeAccent ? { about: `${v.nativeAccent[0].toUpperCase()}${v.nativeAccent.slice(1)} voice` } : {}) }));
    },
    async speak(voice, { text, jyutping }, { fetchImpl, readKey }) {
      const key = await readKey('elevenlabs');
      const ask = more => fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=pcm_24000`, { ...json({ text, model_id: ELEVEN_MODEL, ...more }), headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, signal: within(60000), costMetadata: { action: 'spoken_words' } });
      let r = await ask({ language_code: 'yue' });
      if (r.status === 400 || r.status === 422) r = await ask({});
      const body = await (await need(r, 'ElevenLabs')).json(), pcm = Buffer.from(String(body.audio_base64 ?? ''), 'base64');
      return { pcm, rate: 24000, spans: spansOf(text, jyutping, body.alignment), read: 'text' };
    },
  },
  azure: {
    async list({ fetchImpl, readKey }) {
      const { key, region } = await microsoft(readKey);
      const r = await need(await fetchImpl(`https://${region}.tts.speech.microsoft.com/cognitiveservices/voices/list`, { headers: { 'Ocp-Apim-Subscription-Key': key }, signal: within(15000) }), 'Microsoft');
      return (await r.json()).filter(v => v?.Locale === 'zh-HK' && /^zh-HK-[\w:-]{1,60}$/.test(v.ShortName)).map(v => ({ id: `azure:${v.ShortName}`, name: String(v.DisplayName ?? v.ShortName), service: 'Microsoft', about: WHO[v.Gender] ?? '' }));
    },
    async speak(voice, { text, jyutping }, { fetchImpl, readKey }) {
      const { key, region } = await microsoft(readKey);
      const ask = body => counted({ provider: 'azure', model: 'azure-neural-voice', characters: letters(text) }, () => fetchImpl(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, { method: 'POST', body, headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm', 'User-Agent': 'server' }, signal: within(40000) }));
      const ssml = azureSsml(voice, text, jyutping);
      let r = ssml ? await ask(ssml) : null, read = 'jyutping';
      if (!r || r.status === 400) { r = await ask(azureSsml(voice, text, '')); read = 'text'; }
      return { bytes: Buffer.from(await (await need(r, 'Microsoft')).arrayBuffer()), spans: null, read };
    },
  },
};
/** Microsoft's key and the region it belongs to. */
export async function microsoft(readKey) {
  const [key, region] = await Promise.all([readKey('azureSpeech'), readKey('azureSpeechRegion')]), where = regionName(region);
  if (!key || !where) throw Object.assign(Error('No key'), { details: { credentialStatus: 'missing' } });
  return { key: String(key).trim(), region: where };
}

/** When each syllable is said, from the time of each character. Null unless every one is there. */
export function spansOf(text, jyutping, times) {
  const chars = times?.characters, from = times?.character_start_times_seconds, to = times?.character_end_times_seconds;
  if (!Array.isArray(chars) || from?.length !== chars.length || to?.length !== chars.length || !pairUp(text, jyutping).fits) return null;
  const spans = chars.flatMap((c, i) => (isHan(c) ? [{ c, start: from[i], end: to[i] }] : []));
  if (spans.map(s => s.c).join('') !== [...text].filter(isHan).join('')) return null;
  const good = spans.every((s, i) => Number.isFinite(s.start) && s.end > s.start && (!i || s.start >= spans[i - 1].start));
  return good ? spans.map(({ start, end }) => ({ start, end })) : null;
}

const real = { fetchImpl: trackedFetch, readKey: readProviderSecret, token: () => googleAccessToken() };
const depsOf = deps => ({ ...real, ...deps, token: deps?.token ?? (deps?.fetchImpl ? () => googleAccessToken({ fetchImpl: deps.fetchImpl }) : real.token) });

/** Every voice there is now, and what stands in the way of the others. A service with no key is left out without a word. */
export async function listVoices(deps = {}) {
  const d = depsOf(deps), voices = [], problems = [];
  const all = await Promise.allSettled(Object.values(services).map(s => s.list(d)));
  all.forEach((r, i) => {
    if (r.status === 'fulfilled') { voices.push(...r.value); return; }
    const service = Object.values(SERVICES)[i];
    if (!missing(r.reason)) problems.push(r.reason?.details?.why ? r.reason.message : `We couldn’t ask ${service} for its voices just now.`);
  });
  return { voices, problems };
}

export const voiceOf = id => { const m = /^(google|elevenlabs|azure):([\w:-]{3,90})$/.exec(String(id ?? '')); return m && (m[1] !== 'google' || m[2].startsWith('yue-HK-')) && (m[1] !== 'azure' || m[2].startsWith('zh-HK-')) ? { service: m[1], name: m[2] } : null; };
/** One sound: { bytes (wav) | pcm and rate, spans, read }. */
export async function speakWith(id, phrase, deps = {}) {
  const v = voiceOf(id);
  if (!v) throw say('invalid-argument', 'We don’t know this voice. Choose another one.');
  try { return await services[v.service].speak(v.name, phrase, depsOf(deps)); } catch (e) {
    if (missing(e)) throw say('failed-precondition', `${SERVICES[v.service]} isn’t set up. Choose another voice.`, 'not-set-up');
    // Already in our own words: too busy, no access, AI not agreed to.
    if (typeof e?.code === 'string' && /^[a-z-]+$/.test(e.code)) throw e;
    throw say('unavailable', `${SERVICES[v.service]} couldn’t make this sound just now. Try again, or choose another voice.`);
  }
}
