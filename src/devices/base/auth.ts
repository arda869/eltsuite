// firebase/auth, for every page of ours: see where.ts. A function used for the first time is added here.
import * as real from 'firebase/auth';
import { via } from './where';

export { EmailAuthProvider, GoogleAuthProvider, OAuthProvider, browserPopupRedirectResolver, browserSessionPersistence, inMemoryPersistence, indexedDBLocalPersistence } from 'firebase/auth';
export const createUserWithEmailAndPassword = via('auth', 'createUserWithEmailAndPassword', real.createUserWithEmailAndPassword);
export const getAuth = via('auth', 'getAuth', real.getAuth);
export const initializeAuth = via('auth', 'initializeAuth', real.initializeAuth);
export const isSignInWithEmailLink = via('auth', 'isSignInWithEmailLink', real.isSignInWithEmailLink);
export const linkWithCredential = via('auth', 'linkWithCredential', real.linkWithCredential);
export const linkWithPopup = via('auth', 'linkWithPopup', real.linkWithPopup);
export const onAuthStateChanged = via('auth', 'onAuthStateChanged', real.onAuthStateChanged);
export const reauthenticateWithCredential = via('auth', 'reauthenticateWithCredential', real.reauthenticateWithCredential);
export const reauthenticateWithPopup = via('auth', 'reauthenticateWithPopup', real.reauthenticateWithPopup);
export const reload = via('auth', 'reload', real.reload);
export const signInWithCredential = via('auth', 'signInWithCredential', real.signInWithCredential);
export const signInWithCustomToken = via('auth', 'signInWithCustomToken', real.signInWithCustomToken);
export const signInWithEmailAndPassword = via('auth', 'signInWithEmailAndPassword', real.signInWithEmailAndPassword);
export const signInWithEmailLink = via('auth', 'signInWithEmailLink', real.signInWithEmailLink);
export const signInWithPopup = via('auth', 'signInWithPopup', real.signInWithPopup);
export const signOut = via('auth', 'signOut', real.signOut);
export const updatePassword = via('auth', 'updatePassword', real.updatePassword);
export const updateProfile = via('auth', 'updateProfile', real.updateProfile);
