// The iPhone and iPad app is this same site, packed inside an app (ios-app/, docs/ios.md). This small file is the only
// part of it the website carries: everything that talks to the phone is in src/native/, fetched only inside the app.
import type { AppHost } from '../native/AppHost';

type Bridge = { isNativePlatform?: () => boolean };

/** Are we inside the app? The app puts `Capacitor` on the window before any of our code runs. */
export const inApp = () => {
  try { return (globalThis as { Capacitor?: Bridge }).Capacitor?.isNativePlatform?.() === true; } catch { return false; }
};

/** Ways to sign in that are set up. Each stays hidden until its accounts and keys are ready (docs/ios.md, step 3).
    In the app Google and Apple go on together: Apple asks for both. */
export const SIGN_IN = { appGoogle: false, appApple: false, webApple: false };
export const googleHere = () => !inApp() || SIGN_IN.appGoogle;
export const appleHere = () => (inApp() ? SIGN_IN.appApple : SIGN_IN.webApple);

export const nativeSignIn = () => import('../native/signin');
export const nativePush = () => import('../native/push');
export const nativeHost = (): Promise<{ default: typeof AppHost }> => import('../native/AppHost').then((m) => ({ default: m.AppHost }));
