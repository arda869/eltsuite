import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithEmailAndPassword } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

// In place of src/lib/firebase.ts: the same app and the same offline store, with every service an emulator. Each person's
// browser has addresses of its own (window.__emulators), so the test can cut one person off.
type Where = Record<'auth' | 'firestore' | 'database' | 'functions', number>;
const at = (window as unknown as { __emulators?: Where }).__emulators;
if (!at) throw Error('This copy of the app only runs in its test.');
export const app = initializeApp({ apiKey: 'any', authDomain: '127.0.0.1', projectId: 'demo-collab-roles', databaseURL: 'https://demo-collab-roles.firebaseio.com' });
export const auth = getAuth(app);
connectAuthEmulator(auth, `http://127.0.0.1:${at.auth}`, { disableWarnings: true });
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
connectFirestoreEmulator(db, '127.0.0.1', at.firestore);
export const rtdb = getDatabase(app);
connectDatabaseEmulator(rtdb, '127.0.0.1', at.database);
connectFunctionsEmulator(getFunctions(app, 'us-central1'), '127.0.0.1', at.functions);
connectFunctionsEmulator(getFunctions(app), '127.0.0.1', at.functions);
export const googleProvider = new GoogleAuthProvider();
(window as unknown as { __signIn: unknown }).__signIn = (email: string) => signInWithEmailAndPassword(auth, email, 'not-a-real-one').then(() => true);
// What an owner does here, done as the app does it.
(window as unknown as { __app: unknown }).__app = async () => {
  const files = await import('../../src/lib/sharedDocs'), { setLock } = await import('../../src/collab/provider'), { doc, getDoc } = await import('firebase/firestore');
  return { files, setLock, file: async (id: string) => ({ id, ...(await getDoc(doc(db, 'sharedDocs', id))).data() }) };
};
