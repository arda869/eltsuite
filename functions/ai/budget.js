import { TEXT_MODELS } from './models.js';
// USD accounting uses integer millionths of a dollar; no floating-point balance.
// Existing OpenAI short-context rates retained; Google Cloud rates checked 6 December 2026:
// https://developers.openai.com/api/docs/pricing
// https://cloud.google.com/model-garden/pricing
// https://cloud.google.com/model-garden/partner-models/pricing
export const PILOT_MODEL = 'gpt-6.1-sol';
export const MONTHLY_LIMIT_MICRO_USD = 20_000_000;
// What the cap becomes when a super admin turns the weekly allowance on (ai/weekly.js), and can then change. Every
// job with a monthly budget then draws on that one (ai/month-budget.js); Schwa keeps its own.
export const WEEKLY_MONTHLY_LIMIT_MICRO_USD = 100_000_000;
// The cap is shared by every teacher. With the weekly allowance on, teachers see no money, so the server puts another
// refusal in place of this one (ai/feature-usage.js). The browser uses this file too: nothing here may need Node.
let refusalFor = words => Error(words);
export const setMonthRefusal = f => { refusalFor = f; };
export const monthRefusal = words => refusalFor(words);
export const MAX_INPUT_TOKENS = 100_000;
export const MAX_OUTPUT_TOKENS = 24_000;
// The native import schema and instructions now occupy about 82 KB before source text.
// Allow its full 30 KB source while keeping a bounded request for the pilot.
export const MAX_REQUEST_BYTES = 120_000;
const MAX_INPUT_PRICE = 2;
const MAX_OUTPUT_PRICE = 10;
export const RESERVATION_PER_CALL = MAX_INPUT_PRICE * MAX_INPUT_TOKENS + MAX_OUTPUT_PRICE * MAX_OUTPUT_TOKENS;
// Verified peak, uncached direct API prices, 6 December 2026:
// https://api-docs.deepseek.com/quick_start/pricing/
// Keep this policy explicit: a new model or changed price needs review before
// it can use the larger input allowance. Google-hosted models do not use it.
const DIRECT_DEEPSEEK_PRICES = Object.freeze({
  'deepseek-v4-pro': Object.freeze({ input: 1.32, output: 3.96 }),
  'deepseek-flash': Object.freeze({ input: 0.3, output: 1.2 }),
});
function directDeepSeekPrices(model) {
  const rates = TEXT_MODELS[model];
  if (rates?.api !== 'deepseek') return null;
  const verified = DIRECT_DEEPSEEK_PRICES[model];
  if (!verified || rates.input !== verified.input || rates.output !== verified.output)
    throw Error('The direct DeepSeek model prices need review.');
  return verified;
}
// Recheck provider prices before this date; all generation paths fail closed afterward.
export const PRICE_REVIEW_AFTER = Date.parse('2027-02-01T00:00:00Z');

export function checkModel(model, now = Date.now()) {
  if (!Object.hasOwn(TEXT_MODELS, model) || now >= PRICE_REVIEW_AFTER || modelOutputLimit(model) < 1) throw Error('The pilot model prices need review before generation can continue.');
}
// Direct DeepSeek uses verified peak rates against the same $0.44 reservation.
// Other providers retain the existing conservative input and output floors.
export function inputBudgetRate(model) {
  if (!Object.hasOwn(TEXT_MODELS, model)) throw Error('The AI model is not supported.');
  const rate = TEXT_MODELS[model].input;
  if (!Number.isFinite(rate) || rate <= 0) throw Error('The AI model input price needs review.');
  return directDeepSeekPrices(model)?.input ?? Math.max(MAX_INPUT_PRICE, rate);
}
export function outputBudgetRate(model) {
  if (!Object.hasOwn(TEXT_MODELS, model)) throw Error('The AI model is not supported.');
  const rate = TEXT_MODELS[model].output;
  if (!Number.isFinite(rate) || rate <= 0) throw Error('The AI model output price needs review.');
  return directDeepSeekPrices(model)?.output ?? Math.max(MAX_OUTPUT_PRICE, rate);
}
// Higher-priced models receive smaller limits before content is sent to them.
export function modelInputLimit(model) {
  if (!Object.hasOwn(TEXT_MODELS, model)) throw Error('The AI model is not supported.');
  if (directDeepSeekPrices(model)) {
    // At most 250K conservative input bytes/tokens plus 24K output tokens:
    // Pro $0.42504, Flash $0.10380. This includes reasoning output and leaves
    // room for the complete original context plus one structural repair.
    return Math.min(250000, Math.floor((RESERVATION_PER_CALL - MAX_OUTPUT_TOKENS * outputBudgetRate(model)) / inputBudgetRate(model)));
  }
  return Math.min(MAX_INPUT_TOKENS, Math.floor(MAX_INPUT_PRICE * MAX_INPUT_TOKENS / inputBudgetRate(model)));
}
// A dearer model gets fewer output tokens, never a larger per-call reservation.
export function modelOutputLimit(model) {
  if (!Object.hasOwn(TEXT_MODELS, model)) throw Error('The AI model is not supported.');
  const rates = TEXT_MODELS[model];
  if (!Number.isSafeInteger(rates.maxOutputTokens) || rates.maxOutputTokens < 1) throw Error('The AI model output limit needs review.');
  return Math.min(MAX_OUTPUT_TOKENS, rates.maxOutputTokens, Math.floor((RESERVATION_PER_CALL - modelInputLimit(model) * inputBudgetRate(model)) / outputBudgetRate(model)));
}
// A cap that can't be read is the lower one, never no cap.
const checkedCap = cap => Number.isSafeInteger(cap) && cap >= 0 ? cap : MONTHLY_LIMIT_MICRO_USD;
export function reserveBudget(balance, calls, isAdmin = false, cap = MONTHLY_LIMIT_MICRO_USD) {
  if (!Number.isSafeInteger(balance) || balance < 0 || ![1, 2].includes(calls)) throw Error('Invalid budget record.');
  const reserved = calls * RESERVATION_PER_CALL;
  if (!isAdmin && balance + reserved > checkedCap(cap)) throw monthRefusal('You’ve used this month’s US$20 AI allowance. You can still open your saved plans.');
  return { balance: balance + reserved, reserved };
}
// What each token written to the provider's cache costs over what the budget already counts for it, in millionths of a
// dollar. A half-hour write is a quarter dearer than input. Reads are cheaper, and are still counted in full here.
const CACHE_WRITE = 1.25;
export const cacheWriteExtra = model => Math.max(0, CACHE_WRITE * TEXT_MODELS[model].input - inputBudgetRate(model));
/** Whether a write still fits the money kept back for one call, at the most this request can cost. */
export function cacheWriteFits(model, inputBound, writtenBound, maxOutput) {
  const input = Math.min(inputBound, modelInputLimit(model));
  return input * inputBudgetRate(model) + Math.min(writtenBound, input) * cacheWriteExtra(model) + maxOutput * outputBudgetRate(model) <= RESERVATION_PER_CALL;
}
export function usageCost(usage) {
  const { inputTokens, outputTokens, cacheWriteTokens = 0 } = usage ?? {};
  const model = usage?.model ?? PILOT_MODEL;
  if (!Object.hasOwn(TEXT_MODELS, model)) throw Error('The provider returned an unsupported billing model.');
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 0 || inputTokens > modelInputLimit(model) ||
      !Number.isSafeInteger(outputTokens) || outputTokens < 0 || outputTokens > modelOutputLimit(model) ||
      !Number.isSafeInteger(cacheWriteTokens) || cacheWriteTokens < 0 || cacheWriteTokens > inputTokens) throw Error('The provider returned unexpected usage.');
  // Charge full input price even for cached tokens, to err on the conservative side.
  return Math.ceil(inputTokens * inputBudgetRate(model) + cacheWriteTokens * cacheWriteExtra(model) + outputTokens * outputBudgetRate(model));
}
export function settleBudget(balance, reserved, usages) {
  const cost = usages.reduce((sum, usage) => sum + usageCost(usage), 0);
  if (!Number.isSafeInteger(balance) || balance < reserved || cost > reserved) throw Error('Invalid budget settlement.');
  return { balance: balance - reserved + cost, cost };
}
export function checkRequestSize(body) {
  // Include instructions and output schema as well as the teacher's brief.
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_REQUEST_BYTES) throw Error('The lesson is too long for this pilot request.');
}
// Missing records, owner status and email addresses never grant access.
export function isPilotTeacher(pilotEnabled) { return pilotEnabled === true; }
