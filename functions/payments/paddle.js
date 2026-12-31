// Paddle's API, over plain fetch. Two separate places: sandbox (pretend money) and live, each with its own keys.
// https://developer.paddle.com/api-reference/about/
import { HttpsError } from 'firebase-functions/v2/https';
import { readSecret } from '../secrets/secret-manager.js';

export const ENVS = Object.freeze(['sandbox', 'live']);
const HOST = { sandbox: 'https://sandbox-api.paddle.com', live: 'https://api.paddle.com' };
/** The places keys are kept: made empty by scripts/setup-payment-keys.mjs at deploy. */
export const PAYMENT_SECRETS = Object.freeze({
  sandbox: Object.freeze({ api: 'ELT_PADDLE_SANDBOX_API', webhook: 'ELT_PADDLE_SANDBOX_WEBHOOK' }),
  live: Object.freeze({ api: 'ELT_PADDLE_LIVE_API', webhook: 'ELT_PADDLE_LIVE_WEBHOOK' }),
});

export const problem = (code, reason, message) => new HttpsError(code, message, { reason });

/** What went wrong, for our own code: `status` and Paddle's short code. Never the key, and never Paddle's own words, which
 *  can repeat an email address. */
export class PaddleError extends Error {
  constructor(status, code) { super(`Paddle ${status || 'did not answer'} ${code}`.trim()); this.status = status; this.code = code; }
}

/** call('GET', '/prices/…') → Paddle's `data`. */
export function paddle(env, key, { fetchImpl = fetch, timeout = 15000 } = {}) {
  return async (method, path, body) => {
    let response;
    try {
      response = await fetchImpl(HOST[env] + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(timeout),
        headers: { Authorization: `Bearer ${key}`, 'Paddle-Version': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw new PaddleError(0, ''); }
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new PaddleError(response.status, /^[a-z0-9_]{1,80}$/.test(answer?.error?.code ?? '') ? answer.error.code : '');
    return answer.data;
  };
}
/** The same, with the key saved for sandbox or live. */
export const savedPaddle = async (env, deps = {}) => paddle(env, await (deps.readSecret ?? readSecret)(PAYMENT_SECRETS[env].api, deps.secretFetchImpl), { fetchImpl: deps.fetchImpl, timeout: deps.timeout });

export const note = (what, error, more = {}) => console.error(what, JSON.stringify({ ...more, status: error?.status ?? null, code: String(error?.code ?? 'unknown') }));
