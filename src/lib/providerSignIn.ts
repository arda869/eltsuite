import { linkWithPopup, OAuthProvider, reauthenticateWithPopup, signInWithPopup, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { inApp, nativeSignIn } from './native';

// Signing in with Google or Apple: a small window on the website, the phone's own in the app (src/native/signin.ts).
export const signInWithGoogle = () => (inApp() ? nativeSignIn().then((m) => m.signInWithGoogle()) : signInWithPopup(auth, googleProvider));
export const confirmGoogle = (user: User) => (inApp() ? nativeSignIn().then((m) => m.confirmGoogle(user)) : reauthenticateWithPopup(user, googleProvider));
export const linkGoogle = (user: User) => (inApp() ? nativeSignIn().then((m) => m.linkGoogle(user)) : linkWithPopup(user, googleProvider));
export function signInWithApple() {
  if (inApp()) return nativeSignIn().then((m) => m.signInWithApple());
  const apple = new OAuthProvider('apple.com');
  apple.addScope('email');
  apple.addScope('name');
  return signInWithPopup(auth, apple);
}
