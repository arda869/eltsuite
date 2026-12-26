// One door to whichever speech service compares a recording with its sentence: assess({ audio, text, locale }).
// `audio` is a WAV file (one channel, 16,000 samples a second, thirty seconds at most). It gives back
//   { service, seconds, words: [{ word, start, end, confidence, missing?, sounds: [{ expected, heard, confidence, start, end }], syllables? }] }
// in the form rules.js reads, so another service can take its place without the rest changing.
import { NotSetUp } from './not-set-up.js';
import { beginAttempt, settleAttempt } from '../costs/ledger.js';
import { readSecret } from '../secrets/secret-manager.js';
import { SOUNDS } from './rules.js';
import { readWav } from './measure.js';

export const KEY = 'ELT_AZURE_SPEECH_KEY', REGION = 'ELT_AZURE_SPEECH_REGION';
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

/** Azure Speech, pronunciation assessment, over its web address for short sounds. Nothing is kept by asking this way. */
export function azureService({ key, region, fetchImpl = fetch, timeout = 40000 } = {}) {
  if (!key || !/^[a-z0-9]{3,40}$/.test(region ?? '')) throw new NotSetUp();
  return {
    name: 'azure',
    async assess({ audio, text, locale = LOCALE }) {
      const { samples, rate } = readWav(audio), seconds = samples.length / rate;
      if (rate !== 16000 || seconds > 30.5) throw Error('This recording can’t be checked by itself. Please listen to it.');
      const ask = { ReferenceText: text, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: 'True', PhonemeAlphabet: 'SAPI', NBestPhonemeCount: 5 };
      const attempt = await beginAttempt({ provider: 'azure', model: SERVICE_MODEL, ceilingMicroUsd: 20000, metadata: { action: 'pronunciation_check' } });
      let r;
      try {
        r = await fetchImpl(`https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed`, {
          method: 'POST', body: audio, signal: AbortSignal.timeout(timeout),
          headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json', 'Pronunciation-Assessment': Buffer.from(JSON.stringify(ask), 'utf8').toString('base64') },
        });
      } catch (e) { await settleAttempt(attempt, { status: 'failed', failureCode: 'connection' }); throw e; }
      await settleAttempt(attempt, { usage: r.ok ? { audioSeconds: seconds } : {}, basis: 'estimated_usage', status: r.ok ? 'success' : 'failed', failureCode: r.ok ? null : 'http_' + r.status });
      if (!r.ok) throw Error('The speech service couldn’t check this recording just now.');
      const out = fromAzure(await r.json());
      if (!out) throw Error('The speech service couldn’t hear this recording. Please listen to it.');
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
  return azureService({ key: String(key).trim(), region: String(region).trim().toLowerCase(), fetchImpl });
}
