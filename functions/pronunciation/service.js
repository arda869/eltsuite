// One door to whichever speech service compares a recording with its sentence: assess({ audio, text, locale }).
// `audio` is a WAV file (one channel, 16,000 samples a second, thirty seconds at most). It gives back
//   { service, seconds, words: [{ word, start, end, confidence, missing?, sounds: [{ expected, heard, confidence, start, end }], syllables? }] }
// in the form rules.js reads, so another service can take its place without the rest changing.
import { NotSetUp } from './not-set-up.js';
import { beginAttempt, settleAttempt } from '../costs/ledger.js';
import { readSecret, secretError } from '../secrets/secret-manager.js';
import { PROVIDER_SECRETS } from '../ai/provider-secrets.js';
import { SOUNDS } from './rules.js';
import { RATE, readWav, wavOf } from './measure.js';

// A super admin saves both in Super Admin → AI keys (functions/ai/routing-lab.js).
export const KEY = PROVIDER_SECRETS.azureSpeech, REGION = PROVIDER_SECRETS.azureSpeechRegion;
/** A region as the address needs it: “UK South” and “uksouth” are the same place. Empty when it can't be one. */
export const regionName = v => { const x = String(v ?? '').toLowerCase().replace(/\s+/g, ''); return /^[a-z0-9]{3,40}$/.test(x) ? x : ''; };
export const SERVICE_MODEL = 'azure-pronunciation';
export const LOCALE = 'en-US'; // the only English with every sound named

export { NotSetUp };

const SAME = { hh: 'h', axr: 'ax', ix: 'ax', ux: 'uw', dx: 't', nx: 'n', el: 'l', em: 'm', en: 'n', dg: 'jh' };
export const soundName = s => { const x = String(s ?? '').toLowerCase().replace(/[0-9]/g, ''), y = SAME[x] ?? x; return SOUNDS.has(y) ? y : ''; };
const secs = v => Number(v ?? 0) / 1e7;
const part = (x, k) => x?.PronunciationAssessment?.[k] ?? x?.[k];
/** Two sounds this near each other: we don't guess between them. */
const CLOSE = 0.1;
const round = n => Math.round(n * 1000) / 1000;

/** The service's reply in our own form. */
export function fromAzure(body) {
  const best = body?.NBest?.[0];
  if (body?.RecognitionStatus !== 'Success' || !Array.isArray(best?.Words)) return null;
  // A word started again (“b… boat”, “the the”) comes back as an extra word before it. It is never a mistake.
  const extra = w => part(w, 'ErrorType') === 'Insertion', start = w => String(w?.Word ?? '').toLowerCase();
  const again = new Set(best.Words.flatMap((w, i) => (extra(w) ? [best.Words.slice(i + 1).find(x => !extra(x)), best.Words.slice(0, i).findLast(x => !extra(x))].filter(x => x && start(w)[0] === start(x)[0]) : [])));
  const words = best.Words.filter(w => !extra(w)).map(w => {
    const missing = part(w, 'ErrorType') === 'Omission', score = Number(part(w, 'AccuracyScore') ?? 0) / 100;
    if (missing) return { word: String(w.Word ?? ''), confidence: 0.85, missing: true, sounds: [] };
    const start = secs(w.Offset), end = start + secs(w.Duration);
    const sounds = (w.Phonemes ?? []).flatMap(p => {
      const expected = soundName(p.Phoneme); if (!expected) return [];
      const from = secs(p.Offset), long = secs(p.Duration), accuracy = Number(part(p, 'AccuracyScore') ?? 0) / 100;
      const all = (part(p, 'NBestPhonemes') ?? []).map(x => ({ sound: soundName(x.Phoneme), score: Number(x.Score ?? 0) / 100 })).filter(x => x.sound).sort((a, b) => b.score - a.score);
      const top = all[0], own = all.find(x => x.sound === expected)?.score ?? accuracy, time = { start: round(from), end: round(from + long) };
      if (accuracy >= 0.8 || !top && accuracy >= 0.3 || top?.sound === expected) return [{ expected, heard: expected, confidence: round(Math.max(accuracy, 0.5)), ...time }];
      if (!top || (accuracy < 0.1 && long <= 0.02)) return [{ expected, heard: '', confidence: long <= 0.02 ? 0.82 : 0.6, ...time }];
      return [{ expected, heard: top.sound, confidence: round(Math.min(0.99, top.score * (0.5 + Math.max(0, top.score - own) / 2))), ...(top.score - (all[1]?.score ?? 0) < CLOSE ? { close: true } : {}), ...time }];
    });
    const syllables = (w.Syllables ?? []).map(s => ({ start: round(secs(s.Offset)), end: round(secs(s.Offset) + secs(s.Duration)) }));
    return { word: String(w.Word ?? ''), start: round(start), end: round(end), confidence: round(Math.max(score, 0)), sounds, ...(syllables.length > 1 ? { syllables } : {}), ...(again.has(w) ? { repeated: true } : {}) };
  });
  return { service: 'azure', words };
}

/** One request to Azure Speech's address for short sounds, counted in AI costs. The key goes in a header and nowhere else. */
async function send({ key, region, audio, seconds, text, locale, words = false, fetchImpl, timeout }) {
  // `words`: a mark for each word and nothing under it, for a language whose sounds the service doesn't name.
  const ask = { ReferenceText: text, GradingSystem: 'HundredMark', Granularity: words ? 'Word' : 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: 'True', ...(words ? {} : { PhonemeAlphabet: 'SAPI', NBestPhonemeCount: 5 }) };
  const attempt = await beginAttempt({ provider: 'azure', model: SERVICE_MODEL, ceilingMicroUsd: 20000, metadata: { action: 'pronunciation_check' } });
  let r;
  try {
    r = await fetchImpl(`https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed`, {
      method: 'POST', body: audio, signal: AbortSignal.timeout(timeout),
      headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json', 'Pronunciation-Assessment': Buffer.from(JSON.stringify(ask), 'utf8').toString('base64') },
    });
  } catch (e) { await settleAttempt(attempt, { status: 'failed', failureCode: 'connection' }); throw e; }
  await settleAttempt(attempt, { usage: r.ok ? { audioSeconds: seconds } : {}, basis: 'estimated_usage', status: r.ok ? 'success' : 'failed', failureCode: r.ok ? null : 'http_' + r.status });
  return r;
}

export { send as askMicrosoft };

/** Whether a key and its region work together: one second of silence, sent the way a recording is. Says what to do when not. */
export async function checkAzureSpeech({ key, region, fetchImpl = fetch, timeout = 15000 }) {
  let r;
  try { r = await send({ key, region, audio: wavOf(new Float32Array(RATE)), seconds: 1, text: 'Hello.', locale: LOCALE, fetchImpl, timeout }); }
  catch (e) {
    if (e?.code === 'resource-exhausted') throw secretError('resource-exhausted', 'The ELT Suite spending safeguard stopped this check. Review the pause setting and daily limits in AI costs.', 'not_checked');
    throw secretError('unavailable', `We couldn’t reach Microsoft’s speech service in “${region}”. Check the region, then try again.`, 'connection_error');
  }
  if (r.ok) {
    // Silence has no words, so “no speech heard” is the right answer to it.
    const status = (await Promise.resolve().then(() => r.json()).catch(() => null))?.RecognitionStatus;
    if (typeof status === 'string' && status !== 'Error') return true;
    throw secretError('unavailable', 'Microsoft’s speech service couldn’t finish the check. Try again in a few minutes.', 'server_error');
  }
  const body = r.status === 403 ? await Promise.resolve().then(() => r.text()).catch(() => '') : '';
  if (r.status === 401) throw secretError('failed-precondition', 'Microsoft didn’t accept this key for this region. Copy the key and the region again from the same Speech resource.', 'invalid');
  if (r.status === 403 && /quota/i.test(body)) throw secretError('resource-exhausted', 'This Speech resource has used its allowance. Wait until it starts again, or move it to a paid tier in the Azure portal.', 'quota');
  if (r.status === 403) throw secretError('failed-precondition', 'Microsoft didn’t let this key use the speech service. Check in the Azure portal that the Speech resource is active and open to all networks.', 'permissions');
  if (r.status === 429) throw secretError('resource-exhausted', 'Microsoft is limiting requests just now. Wait a minute and check again.', 'rate_limited');
  throw secretError('unavailable', 'Microsoft’s speech service couldn’t finish the check. Try again in a few minutes.', 'server_error');
}

/** Azure Speech, pronunciation assessment. Nothing is kept by asking this way. */
export function azureService({ key, region, fetchImpl = fetch, timeout = 40000 } = {}) {
  if (!key || regionName(region) !== region) throw new NotSetUp();
  return {
    name: 'azure',
    async assess({ audio, text, locale = LOCALE }) {
      const { samples, rate } = readWav(audio), seconds = samples.length / rate;
      if (rate !== 16000 || seconds > 30.5) throw Error('We can’t check this recording automatically. Please listen to it yourself.');
      const r = await send({ key, region, audio, seconds, text, locale, fetchImpl, timeout });
      if (!r.ok) throw Error('We couldn’t check this recording.');
      const out = fromAzure(await r.json());
      if (!out) throw Error('We couldn’t make out this recording. Please listen to it yourself.');
      return { ...out, seconds };
    },
  };
}

/** For tests: answers with what it was given for that sentence. Never used outside them. */
export const standIn = answers => ({ name: 'stand-in', async assess({ text }) { const a = typeof answers === 'function' ? answers(text) : answers[text]; if (!a) throw Error('No stand-in answer for this sentence.'); return { service: 'stand-in', seconds: 0, ...structuredClone(a) }; } });

/** The service that is set up now. Throws NotSetUp when its key isn't there. */
export async function speechService({ read = readSecret, fetchImpl } = {}) {
  let key, region;
  try { [key, region] = await Promise.all([read(KEY), read(REGION)]); } catch (e) { if (e?.details?.credentialStatus === 'missing') throw new NotSetUp(); throw e; }
  return azureService({ key: String(key).trim(), region: regionName(region), fetchImpl });
}
