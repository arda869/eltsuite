import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { hasAi, type AiGrant } from '../../functions/ai/access.js';
import { useAccount } from '../lib/admin';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
/** Whether this teacher can make things with AI: their plan, or what a super admin chose. null: not known yet. */
export function useAiGrant(): boolean | null {
  const { user } = useAuth();
  const [grant, setGrant] = useState<{ uid: string; of: AiGrant | undefined } | null>(null);
  const uid = user?.uid, account = useAccount(uid);
  useEffect(() => {
    setGrant(null);
    if (!uid) return;
    return onSnapshot(doc(db, 'aiPilot', uid), snap => setGrant({ uid, of: snap.data() as AiGrant | undefined }), () => setGrant(null));
  }, [uid]);
  return uid && account && grant?.uid === uid ? hasAi(grant.of, account) : null;
}
export const useAiPilot = () => useAiGrant() === true;
