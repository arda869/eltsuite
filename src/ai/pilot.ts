import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
/** null: not known yet. */
export function useAiGrant(): boolean | null {
  const { user } = useAuth();
  const [grant, setGrant] = useState<{ uid: string; enabled: boolean } | null>(null);
  const uid = user?.uid;
  useEffect(() => {
    setGrant(null);
    if (!uid) return;
    return onSnapshot(doc(db, 'aiPilot', uid), snap => setGrant({ uid, enabled: snap.data()?.enabled === true }), () => setGrant(null));
  }, [uid]);
  return uid && grant?.uid === uid ? grant.enabled : null;
}
export const useAiPilot = () => useAiGrant() === true;
