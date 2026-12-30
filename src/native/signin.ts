// Google and Apple in the app. Google refuses to sign anyone in inside a web view, so the phone's own window asks, and
// what it gives back signs in to the same Firebase account as on the website. A new account then needs its invitation in
// the same way (loadProfile in lib/teacherProfile.ts).
import { GoogleAuthProvider, OAuthProvider, linkWithCredential, reauthenticateWithCredential, signInWithCredential, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { firebaseConfig } from '../lib/firebaseConfig';
import { onDevice } from '../devices/base/where';
import { keepName } from '../lib/codes';
import { Auth } from './plugins';

/** Someone who closes the window has changed their mind: the same quiet end as a closed Google window on the website. */
const asked = async <T,>(ask: () => Promise<T>): Promise<T> => {
  try { return await ask(); }
  catch (e) { throw /cancell?ed/i.test(String((e as Error)?.message)) ? Object.assign(new Error('closed'), { code: 'auth/popup-closed-by-user' }) : e; }
};
const google = async () => {
  const { credential } = await asked(() => Auth.signInWithGoogle({ skipNativeAuth: true }));
  return GoogleAuthProvider.credential(credential?.idToken ?? null, credential?.accessToken ?? null);
};
export const signInWithGoogle = async () => signInWithCredential(auth, await google());
export const linkGoogle = async (user: User) => linkWithCredential(user, await google());
export const confirmGoogle = async (user: User) => reauthenticateWithCredential(user, await google());

export async function signInWithApple() {
  const r = await asked(() => Auth.signInWithApple({ skipNativeAuth: true }));
  // Apple gives the name once, the first time. It waits here for the profile, as a typed name does.
  if (r.user?.displayName) keepName(r.user.displayName);
  return signInWithCredential(auth, new OAuthProvider('apple.com').credential({ idToken: r.credential?.idToken, rawNonce: r.credential?.nonce }));
}

/** Before an account that signs in with Apple is deleted, Apple wants the sign-in taken back too. Apple asks once more, for a fresh code. */
export async function takeBackApple(user: User) {
  if (onDevice) throw new Error('Not on a device.');
  const { credential } = await asked(() => Auth.signInWithApple({ skipNativeAuth: true }));
  const idToken = await user.getIdToken();
  const r = await fetch(`https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=${firebaseConfig.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId: 'apple.com', tokenType: 'CODE', token: credential?.authorizationCode, idToken }),
  });
  if (!r.ok) throw new Error('Apple sign-in could not be taken back.');
}
