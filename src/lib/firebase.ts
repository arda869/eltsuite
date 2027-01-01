import './learningTab'; // first: whose tab this is
import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, browserSessionPersistence, getAuth, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, inMemoryPersistence } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import { usingTemporaryFirestore } from './firestoreRecovery';
import { onDevice } from './onDevice';
import { inApp } from './whichApp';
import { inCallLesson } from './callSeat';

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
// A lesson shown inside a call is signed in as its own seat, in memory, so the page around it stays signed in as it is.
export const auth = inCallLesson ? initializeAuth(app, { persistence: inMemoryPersistence }) : inApp() ? initializeAuth(app, { persistence: indexedDBLocalPersistence }) : proxyTab ? initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }) : getAuth(app);

// Answers and edits are kept on the device first and sent when the connection returns.
// The device cache is shared by all open tabs, and only one tab talks to the server for all of them,
// using its own sign-in. A view-as-learner tab is signed in as someone else, so it keeps a cache of
// its own; sharing would send the teacher's requests with the learner's sign-in, and they would fail.
function makeDb() {
  if (inCallLesson || proxyTab || usingTemporaryFirestore()) return initializeFirestore(app, { localCache: memoryLocalCache() });
  try {
    const kept = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    onDevice.kept = true;
    return kept;
  } catch {
    return initializeFirestore(app, { localCache: memoryLocalCache() });
  }
}
export const db = makeDb();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const rtdb = getDatabase(app);
