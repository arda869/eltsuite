// The iPhone and iPad apps are this same site, packed inside an app (ios-app/, docs/ios.md). This small file is the only
// part of it the website carries: everything that talks to the phone is in src/native/, fetched only inside the app.
// The app's own screens are asked for in nativeScreens.ts: shared files that sign in or save a phone don't bring them along.
import { inApp } from './whichApp';
export { inApp, whichApp } from './whichApp';

/** Ways to sign in that are set up. Each stays hidden until its accounts and keys are ready (docs/ios.md, step 3).
    In the app Google and Apple go on together: Apple asks for both. */
export const SIGN_IN = { appGoogle: false, appApple: false, webApple: false };
export const googleHere = () => !inApp() || SIGN_IN.appGoogle;
export const appleHere = () => (inApp() ? SIGN_IN.appApple : SIGN_IN.webApple);

export const nativeSignIn = () => import('../native/signin');
export const nativePush = () => import('../native/push');
