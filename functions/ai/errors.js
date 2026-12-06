import { usageCost } from './budget.js';
// Only these fixed messages cross the callable boundary. Never expose provider
// response bodies, keys, prompts, generated content, or arbitrary exception text.
const messages = {
  guidance_privacy: 'This AI request contains unsupported internal guidance data. No request was sent. Please ask an administrator to check the guidance configuration.',
  research: 'The source search did not return usable evidence. No unsupported real-world story has been substituted. Please retry when the source service is available.',
  editorial_patch: 'The proposed editorial edit did not match the draft structure.',
  editorial: 'Automatic editorial repair did not reach the required standard in this run. No unfinished lesson has been created. Your brief and approved plan are safe.',
  billing: 'The AI service reports that the API account has no available quota. Check the billing balance and organisation associated with this API key.',
  credentials: 'The AI service rejected the configured API key. The administrator needs to check the server secret.',
  model_access: 'The API account cannot access the configured model. The administrator needs to check model access.',
  access: 'The AI service denied this request. The administrator needs to check API account permissions and regional availability.',
  rate_limit: 'The AI service temporarily rate-limited this request. Wait before trying again.',
  request: 'The AI service rejected the request format. The administrator needs to check the integration.',
  provider: 'The AI service could not complete the request because of a service error.',
  timeout: 'The AI request exceeded its allotted processing time.',
  connection: 'The server lost its connection to the AI service.',
  input_limit: 'The combined lesson and editorial request exceeded the safe input limit. No new model call was made.',
  output_limit: 'The AI response reached its output limit before completing.',
  incomplete: 'The AI service returned an incomplete response.',
  refusal: 'The AI service declined to generate this content. Revise the brief before trying again.',
  output_validation: 'The AI response did not pass the required content checks.',
  usage: 'The AI service returned unexpected usage information. Generation was stopped to protect the spending allowance.',
  content: 'The generated draft did not pass its content checks. Your saved work is safe; retry this step.',
  sequence: 'The generated stages did not match the approved outline or lesson duration.',
  storage: 'The server could not finish saving the generation result.',
  unknown: 'The server could not complete this generation.',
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
    try { usageCost(usage); knownUsage = Object.freeze({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, ...(usage.model ? { model: usage.model } : {}) }); } catch { /* Unknown usage cannot authorise a repair or a refund. */ }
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
  return { reason, phase: step, message: `${messages[reason]} Your current brief and outline have not been replaced. Start a new generation when ready. [${step}:${reason}]` };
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
