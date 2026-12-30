// The parts of the phone the app uses. The Swift side comes from ios-app/package.json; only what we call is described here.
import { registerPlugin } from '@capacitor/core';

type Listener = { remove: () => Promise<void> };
type Credential = { idToken?: string; accessToken?: string; nonce?: string; authorizationCode?: string };
type SignedIn = { credential: Credential | null; user: { displayName?: string | null } | null };

export const Auth = registerPlugin<{
  signInWithGoogle(o?: { skipNativeAuth?: boolean }): Promise<SignedIn>;
  signInWithApple(o?: { skipNativeAuth?: boolean }): Promise<SignedIn>;
}>('FirebaseAuthentication');

export const Messaging = registerPlugin<{
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  getToken(): Promise<{ token: string }>;
  deleteToken(): Promise<void>;
  addListener(event: 'notificationActionPerformed', then: (e: { notification?: { data?: unknown } }) => void): Promise<Listener>;
  addListener(event: 'tokenReceived', then: (e: { token: string }) => void): Promise<Listener>;
}>('FirebaseMessaging');

export const App = registerPlugin<{
  getLaunchUrl(): Promise<{ url: string } | undefined>;
  addListener(event: 'appUrlOpen', then: (e: { url: string }) => void): Promise<Listener>;
}>('App');

export const Files = registerPlugin<{
  writeFile(o: { path: string; data: string; directory: 'CACHE'; recursive?: boolean }): Promise<{ uri: string }>;
  appendFile(o: { path: string; data: string; directory: 'CACHE' }): Promise<void>;
  rmdir(o: { path: string; directory: 'CACHE'; recursive: boolean }): Promise<void>;
}>('Filesystem');

export const Share = registerPlugin<{ share(o: { files?: string[]; title?: string; text?: string; url?: string }): Promise<unknown> }>('Share');
export const Bars = registerPlugin<{ setStyle(o: { style: 'DARK' | 'LIGHT' }): Promise<void> }>('SystemBars');

/** Our own (ios-app/ios/App/App/PaperPlugin.swift): pages already laid out go to the iPhone's print window, and
 * the strip behind the clock takes the app's colour. The site itself starts under that strip. */
export const Paper = registerPlugin<{ print(o: { html: string; name: string; width: number; height: number }): Promise<void>; clock(o: { colour: string }): Promise<void> }>('Paper');
