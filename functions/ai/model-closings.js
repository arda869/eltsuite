// The models we use, or offer in AI routing, that their company closes or only promises for a while. One list: routing,
// the notice in Super Admin and AI models all read it. Dates are the company's own, from the page beside them, last
// looked up on 29 December 2026. Add a model here as soon as its date is announced; take it out of models.js after it.
//
// closes: the day its company turns it off. From a week before, our server picks another model for the job, even when
//   a super admin saved this one (LAST_WEEK, mediaModelFor and provenRouting in models.js). Nobody waits for the last day.
// promisedUntil: the company promises it until this day and may keep it longer. Super admins are told; nothing changes
//   by itself.
export const MODEL_CLOSINGS = Object.freeze({
  'gpt-4o-transcribe-diarize': { closes: '2027-02-26', source: 'https://developers.openai.com/api/docs/deprecations' },
  'gpt-4o-transcribe': { closes: '2027-02-26', source: 'https://developers.openai.com/api/docs/deprecations' },
  'gpt-4o-mini-transcribe': { closes: '2027-02-26', source: 'https://developers.openai.com/api/docs/deprecations' },
  'music_v1': { closes: '2027-01-31', source: 'https://elevenlabs.io/docs/overview/models' },
  // The date is from Google's Gemini API. We call it through Google Cloud, whose own date we couldn't confirm.
  'gemini-3.1-flash-tts-preview': { promisedUntil: '2027-01-30', source: 'https://ai.google.dev/gemini-api/docs/deprecations' },
  'deepseek-v4.1-flash-1017-maas': { promisedUntil: '2026-12-31', source: 'https://docs.cloud.google.com/gemini/platform/models/maas/deepseek/deepseek-v41-flash-1017' },
  'deepseek-v4.1-flash-maas': { promisedUntil: '2026-11-28', source: 'https://docs.cloud.google.com/gemini/platform/models/maas/deepseek/deepseek-v41-flash' },
});
const DAY = 864e5, LAST_WEEK = 7 * DAY;
/** Super admins hear about a date from this many days before it. */
export const CLOSING_NOTICE_DAYS = 30;

const listed = model => (Object.hasOwn(MODEL_CLOSINGS, model) ? MODEL_CLOSINGS[model] : null);
const at = day => Date.parse(day + 'T00:00:00Z');
/** The first moment our server no longer picks this model, or null when no closing day is known. */
export const stopsUsingAt = model => { const day = listed(model)?.closes; return day ? at(day) - LAST_WEEK : null; };
/** Whether our server must pick another model now. */
export const isClosing = (model, now = Date.now()) => { const stop = stopsUsingAt(model); return stop !== null && now >= stop; };
/** What a screen needs to know: when it closes, or until when it is promised, and when we stop using it. */
export function closingOf(model) {
  const entry = listed(model);
  return entry && { closesAt: entry.closes ? at(entry.closes) : null, promisedUntil: entry.promisedUntil ? at(entry.promisedUntil) : null, stopsUsingAt: stopsUsingAt(model) };
}
