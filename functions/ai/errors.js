import { usageCost } from './budget.js';
import { ContractValidationError, validate } from './contract.js';
// Only these fixed messages cross the callable boundary. Never expose provider
// response bodies, keys, prompts, generated content, or arbitrary exception text.
const messages = {
  guidance_privacy: 'We didn’t send this request, because something in our AI settings isn’t right. Contact us so we can fix it.',
  research: 'We couldn’t find a source we can rely on, so we haven’t made anything up. Try again later, or add a source of your own.',
  editorial_patch: 'We couldn’t apply the corrections to this draft.',
  editorial: 'We couldn’t get this draft good enough, so we haven’t made the lesson.',
  billing: 'AI isn’t working at the moment, because our account with the AI service has run out. Contact us so we can fix it.',
  credentials: 'AI isn’t working at the moment, because the AI service didn’t accept our key. Contact us so we can fix it.',
  model_access: 'AI isn’t working at the moment, because we can’t use the AI model it needs. Contact us so we can fix it.',
  access: 'AI isn’t working at the moment, because the AI service refused our request. Contact us so we can fix it.',
  rate_limit: 'The AI service is busy. Wait a few minutes before you try again.',
  request: 'The AI service couldn’t read our request. Contact us so we can fix it.',
  provider: 'The AI service isn’t working properly at the moment.',
  timeout: 'The AI service took too long, so we stopped.',
  connection: 'We lost our connection to the AI service.',
  input_limit: 'There’s too much text for AI to read at once. Use a shorter text or fewer files.',
  output_limit: 'The answer was too long for AI to finish. Ask for something shorter.',
  incomplete: 'The AI service stopped before it finished.',
  refusal: 'AI wouldn’t write about this. Change your request before you try again.',
  output_validation: 'The AI answer had parts missing or in the wrong place, so we didn’t use it.',
  usage: 'We couldn’t check what this request cost, so we stopped it.',
  content: 'The draft didn’t pass our checks, so we didn’t use it.',
  sequence: 'The draft didn’t follow your outline or the length of your lesson, so we didn’t use it.',
  storage: 'We couldn’t save the draft.',
  unknown: 'We couldn’t finish the draft.',
};
export class GenerationError extends Error {
  constructor(reason) { super(messages[reason] ?? messages.unknown); this.reason = Object.hasOwn(messages, reason) ? reason : 'unknown'; }
}
const validationRules = new Set(['supported_type', 'reference', 'enum', 'object', 'unknown_fields', 'array', 'text', 'boolean', 'number', 'integer']);
const outputValidationDetails = new WeakMap();
function expectedTextConstraint(diagnostic) {
  const source = diagnostic?.expected;
  if (diagnostic?.rule !== 'text' || source?.type !== 'string') return undefined;
  const expected = { type: 'string' };
  for (const field of ['minLength', 'maxLength'])
    if (Number.isSafeInteger(source[field]) && source[field] >= 0 && source[field] <= 1000000) expected[field] = source[field];
  if (source.minimumAfterTrim === true) expected.minimumAfterTrim = true;
  return Object.freeze(expected);
}
// Only complete parsed JSON with verified usage is eligible for the existing
// structural repair. Candidate material stays non-enumerable and server-only.
export class OutputValidationError extends GenerationError {
  constructor({ usage, diagnostic, candidate }) {
    super('output_validation');
    let knownUsage = null;
    try { usageCost(usage); knownUsage = Object.freeze({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, ...(usage.cacheWriteTokens ? { cacheWriteTokens: usage.cacheWriteTokens } : {}), ...(usage.model ? { model: usage.model } : {}) }); } catch { /* Unknown usage cannot authorise a repair or a refund. */ }
    const expected = expectedTextConstraint(diagnostic);
    const validation = Object.freeze(diagnostic?.kind === 'schema' && validationRules.has(diagnostic.rule)
      ? { kind: 'schema', path: typeof diagnostic.path === 'string' && diagnostic.path.length <= 200 && /^output(?:\.[A-Za-z_][\w-]*|\[\d+\])*$/.test(diagnostic.path) ? diagnostic.path : 'output', rule: diagnostic.rule, ...(expected ? { expected } : {}) }
      : { kind: 'json', path: 'output', rule: 'syntax' });
    Object.defineProperties(this, { usage: { value: knownUsage, enumerable: true }, validation: { value: validation, enumerable: true } });
    if (knownUsage && validation.kind === 'schema' && candidate && typeof candidate === 'object' && Buffer.byteLength(JSON.stringify(candidate), 'utf8') <= 200000)
      Object.defineProperty(this, 'candidate', { value: candidate, enumerable: false });
    outputValidationDetails.set(this, { usage: knownUsage, validation });
  }
}
/** Reads a model's complete answer. One that breaks the format keeps what it cost, and what it said when there is enough
 * of it to put right, so a small slip doesn't throw a whole paid answer away. Every text provider uses this. */
export function readOutput(schema, text, usage) {
  let value;
  try { value = JSON.parse(text); } catch { throw new OutputValidationError({ usage, diagnostic: { kind: 'json' } }); }
  try { return validate(schema, value); } catch (error) {
    if (!(error instanceof ContractValidationError)) throw new GenerationError('output_validation');
    throw new OutputValidationError({ usage, diagnostic: { kind: 'schema', path: error.path, rule: error.rule, expected: error.expected }, candidate: value });
  }
}
export function outputValidationDiagnostic(error) {
  const details = outputValidationDetails.get(error);
  return details ? { ...details.validation, ...(details.validation.expected ? { expected: { ...details.validation.expected } } : {}) } : null;
}
export function outputValidationUsage(error) {
  const details = outputValidationDetails.get(error);
  return details?.usage ? { ...details.usage } : null;
}

export function describeFailure(error, phase) {
  const reason = error instanceof GenerationError ? error.reason : 'unknown';
  const step = ['outline', 'plan', 'activities', 'review', 'storage'].includes(phase) ? phase : 'unknown';
  return { reason, phase: step, message: `${messages[reason]} Your brief and outline haven’t changed. Start a new generation when you’re ready. [${step}:${reason}]` };
}
export function httpFailure(status, code) {
  const reason = ['insufficient_quota','credit_balance_exhausted'].includes(code) ? 'billing'
    : status === 401 ? 'credentials'
    : code === 'model_not_found' ? 'model_access'
    : status === 403 ? 'access'
    : status === 429 ? 'rate_limit'
    : status === 400 || status === 422 ? 'request' : 'provider';
  return new GenerationError(reason);
}
