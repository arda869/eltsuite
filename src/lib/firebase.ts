import './learningTab'; // first: whose tab this is
import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, browserSessionPersistence, getAuth, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import { usingTemporaryFirestore } from './firestoreRecovery';
import { inApp } from './whichApp';

export const app = initializeApp(firebaseConfig);
// A "view as a learner" tab, or one open in a class where the teacher is a learner, keeps its sign-in to itself, so the teacher's other tabs stay signed in.
const proxyTab = (() => {
  try {
    return !!sessionStorage.getItem('ll.proxy');
  } catch {
    return false;
  }
})();
// In the iPhone app there are no pop-up windows, and getting ready for them would hold the start up.
export const auth = inApp() ? initializeAuth(app, { persistence: indexedDBLocalPersistence }) : proxyTab ? initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }) : getAuth(app);

// Answers and edits are kept on the device first and sent when the connection returns.
// The device cache is shared by all open tabs, and only one tab talks to the server for all of them,
// using its own sign-in. A view-as-learner tab is signed in as someone else, so it keeps a cache of
// its own; sharing would send the teacher's requests with the learner's sign-in, and they would fail.
/** Whether edits made with no connection are kept on this device: not in a tab that keeps its cache to itself. */
export let keepsOnDevice = false;
function makeDb() {
  if (proxyTab || usingTemporaryFirestore()) return initializeFirestore(app, { localCache: memoryLocalCache() });
  try {
    const kept = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    keepsOnDevice = true;
    return kept;
  } catch {
    return initializeFirestore(app, { localCache: memoryLocalCache() });
  }
}
export const db = makeDb();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const rtdb = getDatabase(app);
