import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

// Open sign-up (publicSettings/signup.open): when on, anyone can make a teacher account without an
// invitation, and the public pages say “Sign up free”. Only a super admin can change it (firestore.rules).
const ref = () => doc(db, 'publicSettings', 'signup');

export type SignUp = { open: boolean; at?: { toDate?: () => Date } | null; by?: string };

export function useSignUp(): SignUp | null {
  const [state, setState] = useState<SignUp | null>(null);
  useEffect(
    () =>
      onSnapshot(
        ref(),
        (s) => setState(s.exists() ? { open: s.data().open === true, at: s.data().at ?? null, by: s.data().by } : { open: false }),
        () => setState({ open: false }),
      ),
    [],
  );
  return state;
}

export function useSignUpOpen(): boolean {
  return useSignUp()?.open === true;
}

export function setSignUpOpen(open: boolean, by: string) {
  return setDoc(ref(), { open, at: serverTimestamp(), by });
}
