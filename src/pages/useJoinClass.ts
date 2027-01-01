import { useRef, useState } from 'react';
import type { ClassDoc } from '../lib/classes';
import { joinClass, reasonOf, type Joined } from '../lib/learning';
import { NO_PIN, codeKind, codeWords, joinProblem, nameGap, noMatch, readCode, secretGap } from './JoinParts';
import { buzz } from '../lib/buzz';

const OWN = 'You teach this class. To see it as your learners do, open it and choose “As a learner”.';

// What the “Join a class” window does, apart from how it looks (JoinClassWindow.tsx): the class code, then the name and
// the PIN, then the class. Its name and colour come only once our server has checked all three.
export function useJoinClass({ classes, myName, given = '' }: { classes: ClassDoc[]; myName: string; given?: string }) {
  const teaches = (raw: string) => classes.some((c) => c.status !== 'deleted' && readCode(c.classCode ?? '') === raw);
  const [code, setCodeNow] = useState(() => readCode(given));
  const ready = codeKind(code) === 'class';
  const [step, setStep] = useState<'code' | 'who' | 'in'>(ready && !teaches(code) ? 'who' : 'code');
  const [name, setName] = useState(myName);
  const [pin, setPin] = useState(NO_PIN);
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(ready && teaches(code) ? OWN : '');
  const [at, setAt] = useState<'code' | 'name' | 'secret' | ''>(''); // which box the error is about
  const [joined, setJoined] = useState<Joined | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]), nameBox = useRef<HTMLInputElement>(null), passwordBox = useRef<HTMLInputElement>(null);
  const secret = usePassword ? password : pin.join('');
  const clear = () => { setError(''); setAt(''); };
  const wrong = (about: typeof at, words: string) => { setError(words); setAt(about); };
  const toSecret = () => (usePassword ? passwordBox.current : boxes.current[Math.max(0, pin.findIndex((d) => !d))])?.focus();

  function next(raw = code) {
    if (codeKind(raw) === 'number') return wrong('code', 'That’s the code of a lesson or a quiz. A class code looks like ABC-123.');
    if (codeKind(raw) !== 'class' && raw) buzz('no');
    if (codeKind(raw) !== 'class') return wrong('code', raw ? 'A class code looks like ABC-123. Check it and try again.' : 'Type the code first.');
    if (teaches(raw)) return wrong('code', OWN);
    clear();
    setStep('who');
  }
  async function join() {
    if (busy) return;
    const noName = nameGap(name), noSecret = secretGap(secret, usePassword);
    if (noName) { wrong('name', noName); return nameBox.current?.focus(); }
    if (noSecret) { wrong('secret', noSecret); return toSecret(); }
    clear();
    setBusy(true);
    try {
      setJoined(await joinClass(codeWords(code), name.trim(), secret));
      setStep('in');
    } catch (e) {
      const why = reasonOf(e);
      if (noMatch((e as { code?: string }).code ?? '')) buzz('no');
      wrong('secret', why === 'own' ? OWN : why === 'many' ? (e as Error).message : joinProblem((e as { code?: string }).code ?? '', usePassword));
      // What was typed stays: the name is wrong as often as the PIN, and only what is wrong is typed again.
      window.setTimeout(() => { nameBox.current?.focus(); nameBox.current?.select(); }, 0);
    } finally {
      setBusy(false);
    }
  }
  return {
    step, code, name, pin, password, usePassword, busy, error, at, joined, boxes, nameBox, passwordBox, next, join,
    setCode: (raw: string) => { setCodeNow(raw); clear(); },
    setName: (v: string) => { setName(v); if (at === 'name') clear(); },
    setPin: (v: string[]) => { setPin(v); if (v.some(Boolean)) clear(); },
    setPassword: (v: string) => { setPassword(v); clear(); },
    otherSecret: () => { setUsePassword((v) => !v); clear(); },
    changeCode: () => { setCodeNow(''); setPin(NO_PIN); setPassword(''); clear(); setStep('code'); },
  };
}
export type JoinClass = ReturnType<typeof useJoinClass>;
