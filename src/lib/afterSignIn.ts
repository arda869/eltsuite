import { isHere } from './site';
// Where to go back to after signing in (a shared link opened while signed out).
export const AFTER_SIGN_IN = 'll.afterSignIn';

// Only an address inside ELT Suite, never one that leads to another site.
const inside = (address: string) => /^\/(?![/\\])/.test(address);
export function ownAddress(address: string): string {
  if (!inside(address)) return '';
  try {
    const url = new URL(address, location.origin), own = url.pathname + url.search + url.hash;
    return isHere(url) && inside(own) ? own : '';
  } catch {
    return '';
  }
}

/** The page someone asked for, kept in this tab until they have signed in. */
export function keepAddress(address: string) {
  try {
    const own = ownAddress(address);
    if (own) sessionStorage.setItem(AFTER_SIGN_IN, own);
  } catch {
    /* This browser may block session storage: they start at Home. */
  }
}
export function keptAddress(): string {
  try {
    return ownAddress(sessionStorage.getItem(AFTER_SIGN_IN) ?? '');
  } catch {
    return '';
  }
}

// Learners have pages of their own, and a few they share with teachers.
export const forLearnersOnly = (address: string) => /^\/(learn|recap|notebook|discuss)(?=[/?#]|$)/.test(address);
const forLearnersToo = (address: string) => /^\/(people|messages|settings|doc)(?=[/?#]|$)/.test(address);
export const canGoBackTo = (address: string, learner: boolean) =>
  !!address && (learner ? forLearnersOnly(address) || forLearnersToo(address) : !forLearnersOnly(address));
