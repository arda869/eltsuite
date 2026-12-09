import { GenerationError } from './errors.js';

// These are application-owned research containers, never lesson context. Keep
// the reviewed teaching guidance in code; do not attach its research records.
// Do not match ordinary source/reference fields: teachers' selected material
// and licensed factual sources still need their own context and attribution.
const privateContainers = new Set([
  'knowledgehub', 'referenceknowledgehub', 'privateknowledge',
  'knowledgehubsources', 'knowledgehubmetadata', 'knowledgehubprovenance',
  'privateknowledgesources', 'privateknowledgemetadata',
  'researchdossier', 'sourcedossier', 'sourcebooks', 'sourcebooktitles',
  'sourcebibliography', 'sourceprovenance', 'sourceaudit',
  'trainingcorpus', 'trainingbibliography',
]);
const normaliseKey = key => key.normalize('NFKC').toLowerCase().replace(/[\s_.-]/g, '');

/**
 * Reject the entire request before capture, token counting or model delivery.
 * This is a structured-data boundary, not a censor for teacher-authored prose
 * or a claim that arbitrary source-identifying text can be detected reliably.
 */
export function assertNoPrivateKnowledge(input) {
  const seen = new WeakSet();
  const pending = [input];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    for (const key of Object.keys(value)) {
      if (privateContainers.has(normaliseKey(key))) throw new GenerationError('guidance_privacy');
      pending.push(value[key]);
    }
  }
}
