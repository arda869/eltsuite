import type { Line } from '../line';

// Signing in, the server's functions and notifications, for a device. Whoever has the device is signed in from the start.
const no = async () => { throw Object.assign(new Error('Not on a device.'), { code: 'unavailable' }); };

export function restFor(line: Line) {
  const { who } = line, token = { token: '', claims: {} };
  const user = { uid: who.uid, email: who.email, displayName: who.name, emailVerified: true, isAnonymous: false, photoURL: null, providerData: [{ providerId: 'password' }], metadata: {}, getIdToken: async () => '', getIdTokenResult: async () => token };
  const auth = { currentUser: user, app: { name: '[DEFAULT]' }, authStateReady: async () => {} };
  const call = async (name: string, data: unknown) => {
    try { return { data: JSON.parse(await line.call(name, JSON.stringify(data ?? {}))) as unknown }; } catch (e) {
      const { code = 'internal', message = '', details } = e as { code?: string; message?: string; details?: unknown };
      throw Object.assign(new Error(message), { code: code.startsWith('functions/') ? code : 'functions/' + code, details, name: 'FirebaseError' });
    }
  };
  return {
    app: { initializeApp: () => auth.app, deleteApp: async () => {}, onLog: () => {} },
    auth: {
      getAuth: () => auth, initializeAuth: () => auth, isSignInWithEmailLink: () => false,
      onAuthStateChanged: (_a: unknown, f: (u: unknown) => void) => { let on = true; queueMicrotask(() => { if (on) f(user); }); return () => { on = false; }; },
      reload: async () => {}, updateProfile: async () => {}, signOut: no,
    },
    functions: {
      getFunctions: () => ({}),
      httpsCallable: (_f: unknown, name: string) => Object.assign((data?: unknown) => call(name, data), { stream: async (data?: unknown) => { const done = call(name, data); done.catch(() => {}); return { stream: (async function* () { /* nothing comes on its way */ })(), data: done.then((r) => r.data) }; } }),
    },
    messaging: { isSupported: async () => false, getMessaging: () => ({}), getToken: no, deleteToken: async () => true },
  };
}
