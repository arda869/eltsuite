// Is this really from Paddle? Paddle signs each event with the notification destination's secret key: the header
// Paddle-Signature is "ts=<seconds>;h1=<hex>", and h1 is the HMAC-SHA256 of "<ts>:<the body, byte for byte>".
// https://developer.paddle.com/webhooks/about/signature-verification/
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Paddle's own libraries allow 5 seconds. Starting a sleeping server can take longer than that, so we allow 30. An event
 *  sent again inside that time does nothing: each event counts once (webhook.js). */
export const TOLERANCE_MS = 30000;

/** { ts, h1: [] }, or null. More than one h1 can come while a secret key is being changed. */
export function readHeader(header) {
  if (typeof header !== 'string' || header.length > 1000) return null;
  let ts = ''; const h1 = [];
  for (const part of header.split(';')) {
    const at = part.indexOf('='), name = part.slice(0, at).trim(), value = part.slice(at + 1).trim();
    if (name === 'ts') { if (ts) return null; ts = value; }
    if (name === 'h1' && /^[0-9a-f]{64}$/.test(value)) h1.push(value);
  }
  return /^\d{9,11}$/.test(ts) && h1.length && h1.length <= 5 ? { ts, h1 } : null;
}
/** Recent enough? Also refuses a time ahead of ours. */
export const isRecent = (ts, now = Date.now()) => Math.abs(now - Number(ts) * 1000) <= TOLERANCE_MS;

export function isSigned(raw, { ts, h1 }, secret) {
  if (!secret || !Buffer.isBuffer(raw)) return false;
  const want = createHmac('sha256', secret).update(`${ts}:`).update(raw).digest();
  return h1.map((h) => timingSafeEqual(Buffer.from(h, 'hex'), want)).includes(true);
}
