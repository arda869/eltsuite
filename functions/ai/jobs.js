import { creationTypeOf } from './creation-type.js';
// Callable execution is capped at 540 seconds. Add a full minute of grace before
// treating an interrupted invocation as abandoned. Never restart it automatically.
export const RUNNING_JOB_MAX_AGE_MS = 600_000;
export function isAbandonedJob(status, createdAtMs, now = Date.now()) {
  return status === 'running' && Number.isFinite(createdAtMs) && createdAtMs > 0
    && now - createdAtMs >= RUNNING_JOB_MAX_AGE_MS;
}
// A job's fingerprint says which request it answers, and what is being made is part of it. A request for an
// exam now makes self-practice (creationTypeOf), but a job started before that kept 'exam' in its
// fingerprint. So the same request, sent again as an exam, matches either form. The first is the one a new job keeps.
export function requestFingerprints(sentType, fingerprintFor) {
  const made = creationTypeOf(sentType);
  return sentType === 'exam' ? [fingerprintFor(made), fingerprintFor('exam')] : [fingerprintFor(made)];
}
