import { load, persist } from './store';
type U = { uid: string; email: string; displayName: string; password?: string; providers?: string[] };
const users = () => load<Record<string, U>>('mockauth', {});
export type User = { uid: string; email: string | null; displayName: string | null; providerData: {providerId:string}[]; getIdTokenResult: () => Promise<{ claims: Record<string, unknown> }>; getIdToken: () => Promise<string>; delete: () => Promise<void> };
const asUser = (u: U): User => ({ uid: u.uid, email: u.email, displayName: u.displayName, providerData:(u.providers|| (u.password?['password']:[])).map(providerId=>({providerId})), getIdTokenResult: async () => ({ claims: {} }), getIdToken: async () => `id:${u.uid}:${Date.now()}`, delete: async () => { const all=users();delete all[u.uid];persist('mockauth',all); } });
const autos: Record<string, { currentUser: User | null; app: { name: string } }> = {};
// Signed in for this page only, and nowhere another page can see: the lesson inside a call.
export const inMemoryPersistence = { memory: true };
let inMemory = false;
export function getAuth(app: { name: string } = { name: '[DEFAULT]' }) {
  if (!autos[app.name]) {
    const cur = app.name === '[DEFAULT]' ? sessionStorage.getItem('mockuid') ?? localStorage.getItem('mockuid') : null;
    const u = cur ? users()[cur] : null;
    autos[app.name] = { currentUser: u ? asUser(u) : null, app };
  }
  return autos[app.name];
}
const cbs: ((u: User | null) => void)[] = [];
export function onAuthStateChanged(auth: ReturnType<typeof getAuth>, cb: (u: User | null) => void) {
  cbs.push(cb);
  const timer = setTimeout(() => cb(auth.currentUser), 0);
  return () => { clearTimeout(timer); const i = cbs.indexOf(cb); if (i >= 0) cbs.splice(i, 1); };
}
function setCur(auth: ReturnType<typeof getAuth>, u: User | null) {
  auth.currentUser = u;
  if (inMemory) return void cbs.forEach((c) => c(u));
  if (auth.app.name === '[DEFAULT]') {
    if (u) sessionStorage.setItem('mockuid', u.uid);
    else sessionStorage.removeItem('mockuid');
    cbs.forEach((c) => c(u));
  }
}
export async function createUserWithEmailAndPassword(auth: ReturnType<typeof getAuth>, email: string, password: string) {
  // As slow as the database is made to be (firestore.ts): an account is a trip of its own.
  const lag = Number(sessionStorage.getItem('mockfs-lag')) || 0;
  if (lag) { (globalThis as { __trips?: { at: number }[] }).__trips?.push({ at: performance.now() }); await new Promise((r) => setTimeout(r, lag)); }
  const all = users();
  const uid = 'u' + Math.random().toString(36).slice(2, 10);
  all[uid] = { uid, email, displayName: '', password };
  persist('mockauth', all);
  const user = asUser(all[uid]);
  setCur(auth, user);
  return { user };
}
export async function signInWithEmailAndPassword(auth: ReturnType<typeof getAuth>, email: string, password: string) {
  const u = Object.values(users()).find((x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
  if (!u) throw Object.assign(new Error('auth/invalid-credential'), { code: 'auth/invalid-credential' });
  setCur(auth, asUser(u));
  return { user: asUser(u) };
}
export async function signOut(auth: ReturnType<typeof getAuth>) {
  setCur(auth, null);
}
export async function updatePassword(user:User,password:string) {return linkWithCredential(user,{email:user.email!,password});}
export async function deleteUser() {}
export const isSignInWithEmailLink = () => false;
export async function signInWithEmailLink() {
  throw new Error('not in mock');
}
export async function sendSignInLinkToEmail() { throw new Error('Use the branded account email service.'); }
export async function signInWithPopup(auth: ReturnType<typeof getAuth>) {
  // The address chosen in Google’s window; 'closed' closes it.
  const chosen = sessionStorage.getItem('mockGoogle');
  if (chosen === 'closed') throw Object.assign(new Error('closed'), { code: 'auth/popup-closed-by-user' });
  if (chosen) return signInWithCredential(auth, { providerId: 'google.com', idToken: chosen });
  throw new Error('not in mock');
}
export class GoogleAuthProvider {
  setCustomParameters() {}
  static credential = (idToken: string | null, accessToken: string | null) => ({ providerId: 'google.com', idToken, accessToken });
}
export class OAuthProvider {
  constructor(readonly providerId: string) {}
  addScope() {}
  credential = (o: { idToken?: string; rawNonce?: string }) => ({ providerId: this.providerId, ...o });
}
export async function linkWithPopup() { throw new Error('not in mock'); }
export const indexedDBLocalPersistence = {};
// A pass from the phone's own sign-in window (src/native/signin.ts). Its idToken is the email here.
export async function signInWithCredential(auth: ReturnType<typeof getAuth>, c: { providerId: string; idToken?: string | null }) {
  const all = users(), email = String(c.idToken);
  let u = Object.values(all).find((x) => x.email === email);
  if (!u) { u = { uid: 'n' + Math.random().toString(36).slice(2, 10), email, displayName: '', providers: [c.providerId] }; all[u.uid] = u; persist('mockauth', all); }
  setCur(auth, asUser(u));
  return { user: asUser(u) };
}
// Harness helper: make a teacher account and sign in as it.
export function mockSignInTeacher(name = 'Arda') {
  const all = users();
  let t = Object.values(all).find((u) => u.email === 'teacher@example.com');
  if (!t) {
    t = { uid: 'teacher1', email: 'teacher@example.com', displayName: name };
    all[t.uid] = t;
    persist('mockauth', all);
  }
  sessionStorage.setItem('mockuid', t.uid);
}
export async function sendPasswordResetEmail() { throw new Error('Use the branded account email service.'); }
export async function updateProfile(u: User, p: { displayName?: string }) {
  const delay = Number(sessionStorage.getItem('mockauth-profile-delay') || 0);
  if (delay) await new Promise((r) => setTimeout(r, delay));
  if (p.displayName) {
    u.displayName = p.displayName;
    const all = users();
    if (all[u.uid]) { all[u.uid].displayName = p.displayName; persist('mockauth', all); }
  }
}
export async function sendEmailVerification() {}
export async function reauthenticateWithPopup() {}
export async function reauthenticateWithCredential(user: User, credential: { email: string; password: string }) {
  const u = users()[user.uid];
  if (u?.password && u.password !== credential.password) throw Object.assign(new Error('auth/invalid-credential'), { code: 'auth/invalid-credential' });
}
export const EmailAuthProvider = { credential: (email:string,password:string) => ({email,password}) };
export async function fetchSignInMethodsForEmail() { return []; }
export async function setPersistence() {}
export const browserLocalPersistence = {};
export async function linkWithCredential(user:User,credential:{email:string;password:string}) {
 const all=users(),u=all[user.uid];if(!u||u.email!==credential.email)throw Error('Wrong account');
 if(sessionStorage.getItem('mock-link-recent')){sessionStorage.removeItem('mock-link-recent');throw Object.assign(Error('Recent sign-in needed'),{code:'auth/requires-recent-login'});}
 u.password=credential.password;u.providers=[...new Set([...(u.providers||[]),'password'])];persist('mockauth',all);user.providerData=u.providers.map(providerId=>({providerId}));return {user};
}
export async function signInWithRedirect() {}
export async function getRedirectResult() { return null; }
export const initializeAuth = (app: { name: string }, o?: { persistence?: unknown }) => { const a = getAuth(app); if (o?.persistence === inMemoryPersistence) { inMemory = true; a.currentUser = null; } return a; };
export const browserSessionPersistence = {};
export const browserPopupRedirectResolver = {};
// A one-time pass from the server function (a super admin signing in as someone): “pass:” and the account's id here.
export async function signInWithCustomToken(auth: ReturnType<typeof getAuth>, token: string) {
  const u = users()[token.replace(/^pass:/, '')];
  if (!u) throw Object.assign(new Error('No such pass'), { code: 'auth/invalid-custom-token' });
  setCur(auth, asUser(u));
  return { user: asUser(u) };
}

export async function reload() {}

// The admin SDK's accounts, for the services that run in the browser here.
export const mockIdentities = {
  createUser: async (u: { uid: string; email: string; password: string; displayName: string }) => { const all = users(); all[u.uid] = { ...u }; persist('mockauth', all); return u; },
  // An id token here is “id:”, the account and when it signed in; every sign-in with one is with a password.
  verifyIdToken: async (token: string) => { const [, uid, at] = /^id:([^:]+):(\d+)$/.exec(token) ?? []; const u = users()[uid ?? '']; if (!u) throw Object.assign(new Error('bad token'), { code: 'auth/argument-error' }); return { uid: u.uid, email: u.email, auth_time: Number(at) / 1000, firebase: { sign_in_provider: 'password' } }; },
  // The time a password last changed: here, a number made from the password.
  getUser: async (uid: string) => { const u = users()[uid]; if (!u) throw Object.assign(new Error('gone'), { code: 'auth/user-not-found' }); return { uid, email: u.email, disabled: false, tokensValidAfterTime: String([...(u.password ?? '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1e9, 7)) }; },
  // `mockNoPass` in localStorage: the server's account may not sign passes.
  createCustomToken: async (uid: string) => { if (localStorage.getItem('mockNoPass')) throw new Error('Permission iam.serviceAccounts.signBlob denied'); return 'pass:' + uid; },
  updateUser: async (uid: string, patch: { password?: string }) => { const all = users(); if (!all[uid]) throw Object.assign(new Error('gone'), { code: 'auth/user-not-found' }); all[uid] = { ...all[uid], ...patch }; persist('mockauth', all); },
  deleteUser: async (uid: string) => { const all = users(); if (!all[uid]) throw Object.assign(new Error('gone'), { code: 'auth/user-not-found' }); delete all[uid]; persist('mockauth', all); },
};
