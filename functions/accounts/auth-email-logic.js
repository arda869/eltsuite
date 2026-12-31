import { createHash, randomUUID } from 'node:crypto';
import { button, esc, frame, h1, p, pad, small } from '../notifications/email-layout.js';
import { fromTemplate } from '../emails/render.js';
import { EMAIL } from '../emails/catalogue.js';
import { publishedEmail } from '../emails/store.js';

const HOUR = 3600000;
const SITE = 'https://eltsuite.com';
const ACCEPTED = Object.freeze({ accepted: true });
const MAX_ATTEMPTS = 3;
// Longer than the longest worker timeout, so the sweeper cannot start another
// send while the original worker is still running.
const CLAIM_LEASE_MS = 10 * 60_000;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000];
// These records are removed by the daily expiry sweep. A far-future timestamp
// also keeps them out of the due-job query even if cleanup is delayed.
const NON_RETRYABLE_DELAY_MS = 365 * 86400000;
const hash = value => createHash('sha256').update(value).digest('hex');
const milliseconds = value => value?.toMillis?.() ?? value?.getTime?.() ?? (Number.isFinite(Number(value)) ? Number(value) : 0);

export function parseAuthEmailRequest(data) {
  const kind = data?.kind;
  const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (!['reset', 'link'].includes(kind) || email.length > 254 || !/^[^\s@/<>,;:()"]+@[^\s@/<>,;:()"]+\.[^\s@/<>,;:()"]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  return { kind, email };
}

// Reserve a send without looking up the account. Existing and unknown addresses get the
// same response and take the same server path; only the background worker sees Auth users.
export async function queueAuthEmail(db, data, ip, now = Date.now()) {
  const { kind, email } = parseAuthEmailRequest(data);
  const hour = Math.floor(now / HOUR);
  const address = String(ip || 'unknown').slice(0, 100);
  const ipRef = db.doc(`authEmailRateLimits/ip_${hash(`${address}|${hour}`)}`);
  const emailRef = db.doc(`authEmailRateLimits/email_${hash(`${email}|${hour}`)}`);
  const globalRef = db.doc(`authEmailRateLimits/global_${hour}`);
  const jobRef = db.collection('authEmailJobs').doc();
  await db.runTransaction(async tx => {
    const [ipLimit, emailLimit, globalLimit] = await Promise.all([
      tx.get(ipRef), tx.get(emailRef), tx.get(globalRef),
    ]);
    const ipCount = ipLimit.get('count') || 0;
    const emailCount = emailLimit.get('count') || 0;
    const globalCount = globalLimit.get('count') || 0;
    if (ipCount >= 60 || emailCount >= 3 || globalCount >= 200) return;
    const expiresAt = new Date((hour + 48) * HOUR);
    tx.set(ipRef, { count: ipCount + 1, expiresAt });
    tx.set(emailRef, { count: emailCount + 1, expiresAt });
    tx.set(globalRef, { count: globalCount + 1, expiresAt });
    tx.create(jobRef, { kind, email, status: 'pending', attempts: 0, createdAt: new Date(now), nextAttemptAt: new Date(now), expiresAt: new Date(now + 86400000) });
  });
  return ACCEPTED;
}

/** who: { name, email }. own: the template from Super Admin → Emails, or null. */
export function authEmailMessage(kind, link, now = new Date(), who = {}, own = null) {
  if (typeof link !== 'string' || !/^https:\/\//.test(link)) throw new Error('A secure action link is required.');
  const reset = kind === 'reset';
  if (!reset && kind !== 'link') throw new Error('Unknown account email type.');
  const title = reset ? 'Reset your ELT Suite password' : 'Sign in to ELT Suite';
  // Firebase's own sign-in mail includes a timestamp so repeated links do not get
  // hidden together in one email thread.
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const subject = reset ? title : `${title} · ${stamp}`;
  const intro = reset
    ? 'We received a request to reset your ELT Suite password. Choose a new password using the link below.'
    : 'We received a request to sign in to ELT Suite. Use the link below to finish signing in.';
  const label = reset ? 'Reset password' : 'Sign in';
  const requestedAt = reset ? '' : small(`Requested at ${stamp}.`);
  const fallback = small(`If the button doesn’t work, open this link:<br><a class="link" href="${esc(link)}" style="color:#975f40;word-break:break-all">${esc(link)}</a>`);
  const html = frame({
    title,
    preview: intro,
    body: pad(h1(title) + p(esc(intro)) + requestedAt + button(link, label) + small('If you didn’t request this, you can ignore this email.') + fallback),
    footer: 'This link is for your ELT Suite account.',
  });
  const text = [title, intro, ...(reset ? [] : [`Requested at ${stamp}.`]), `${label}: ${link}`, `If the button doesn’t work, open this link: ${link}`, 'If you didn’t request this, you can ignore this email.'].join('\n\n');
  return fromTemplate(EMAIL[reset ? 'reset' : 'sign-in'], own, { values: { firstName: String(who.name ?? '').trim().split(/\s+/)[0], email: who.email ?? '', requested: stamp }, links: { action: link } }, { subject, html, text });
}

// Firestore events may be delivered more than once. Only preparation is retryable.
// Before SMTP starts, persist a non-retryable `sending` state. SMTP may accept a
// message even if its acknowledgement or the following Firestore write fails, so
// neither a sending nor an uncertain job may be sent automatically again.
// No action link is written to Firestore.
export async function deliverAuthEmailJob({ db, auth, jobRef, send, now = new Date() }) {
  let job = null;
  await db.runTransaction(async tx => {
    const saved = await tx.get(jobRef);
    if (!saved.exists || saved.get('status') === 'sent' || milliseconds(saved.get('nextAttemptAt')) > now.getTime()) return;
    const attempts = saved.get('attempts') || 0;
    if (attempts >= MAX_ATTEMPTS) {
      tx.delete(jobRef);
      return;
    }
    if (!['pending', 'retry', 'claimed'].includes(saved.get('status'))) return;
    job = { kind: saved.get('kind'), email: saved.get('email'), attempts: attempts + 1, claimId: randomUUID() };
    tx.update(jobRef, { status: 'claimed', claimId: job.claimId, attempts: job.attempts, claimedAt: now, nextAttemptAt: new Date(now.getTime() + CLAIM_LEASE_MS) });
  });
  if (!job) return 'not-due-or-complete';
  let message;
  try {
    let user;
    try {
      user = await auth.getUserByEmail(job.email);
    } catch (error) {
      if (error?.code === 'auth/user-not-found') {
        await jobRef.delete();
        return 'unknown-address';
      }
      throw error;
    }
    if (user.disabled) {
      await jobRef.delete();
      return 'disabled-account';
    }
    const link = job.kind === 'reset'
      ? await auth.generatePasswordResetLink(job.email)
      : await auth.generateSignInWithEmailLink(job.email, { url: `${SITE}/auth/link`, handleCodeInApp: true });
    const own = await publishedEmail(db, job.kind === 'reset' ? 'reset' : 'sign-in');
    message = { to: job.email, ...authEmailMessage(job.kind, link, now, { name: user.displayName, email: job.email }, own) };
    // A failed transaction is still before SMTP. The claimed lease will expire
    // and let a later worker prepare a new action link safely.
    let ready = false;
    await db.runTransaction(async tx => {
      ready = false;
      const saved = await tx.get(jobRef);
      if (!saved.exists || saved.get('claimId') !== job.claimId || saved.get('status') !== 'claimed') return;
      tx.update(jobRef, { status: 'sending', nextAttemptAt: new Date(now.getTime() + NON_RETRYABLE_DELAY_MS), sendingAt: new Date() });
      ready = true;
    });
    if (!ready) return 'claim-lost';
  } catch (error) {
    const exhausted = job.attempts >= MAX_ATTEMPTS;
    const retryAt = exhausted ? null : new Date(Date.now() + RETRY_DELAYS_MS[job.attempts - 1]);
    await db.runTransaction(async tx => {
      const saved = await tx.get(jobRef);
      if (!saved.exists || saved.get('claimId') !== job.claimId || saved.get('status') !== 'claimed') return;
      if (exhausted) tx.delete(jobRef);
      else tx.update(jobRef, { status: 'retry', nextAttemptAt: retryAt });
    });
    return exhausted ? 'failed-after-retries' : 'retry-scheduled';
  }
  try {
    await send(message);
  } catch {
    // An SMTP error does not prove non-delivery. Leave the job non-retryable
    // even if this status write also fails; `sending` already blocks a resend.
    await jobRef.update({ status: 'uncertain', nextAttemptAt: new Date(now.getTime() + NON_RETRYABLE_DELAY_MS) }).catch(() => {});
    return 'delivery-uncertain';
  }
  // SMTP accepted the message. If this status write fails, `sending` still
  // prevents another attempt. The short-lived record has no action link.
  try {
    await jobRef.update({ status: 'sent', nextAttemptAt: new Date(now.getTime() + NON_RETRYABLE_DELAY_MS) });
  } catch {
    return 'accepted-status-pending';
  }
  await jobRef.delete().catch(() => {});
  return 'sent';
}
