import { useState, type ComponentType, type ReactNode } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useAppSwitches } from '../lib/admin';
import { db } from '../lib/firebase';
import { useSchwaPrefs } from './SchwaHost';

type Parts = {
  Section: ComponentType<{ title: string; children: ReactNode }>;
  Row: ComponentType<{ title: string; hint?: string; children: ReactNode }>;
  Toggle: ComponentType<{ on: boolean; onChange: (v: boolean) => void; label: string }>;
};
// Settings, Notifications and tips: the teacher's two choices about Schwa, kept with their account. Not there
// when Schwa is switched off for them.
export function SchwaSettings({ uid, Section, Row, Toggle }: { uid: string } & Parts) {
  const prefs = useSchwaPrefs(uid), { ready, of } = useAppSwitches(), [error, setError] = useState('');
  if (!ready || !prefs || !of('schwa').on) return null;
  const save = (k: 'bar' | 'first', v: boolean) => { setError(''); void updateDoc(doc(db, 'users', uid), { [`schwa.${k}`]: v }).catch(() => setError('We couldn’t save your changes. Check your connection and try again.')); };
  return (
    <Section title="Schwa">
      {prefs.bar && (
        <Row title="Speaks first" hint="Short tips in the bar: a quicker way, where something is, or something new. Off: only when you ask">
          <Toggle label="Speaks first" on={prefs.first} onChange={(v) => save('first', v)} />
        </Row>
      )}
      <Row title="Schwa in the bar" hint={prefs.bar ? 'Shows you where things are in ELT Suite. When this setting is off, Schwa is put away' : 'Schwa is put away. Turn this setting on to see Schwa again'}>
        <Toggle label="Schwa in the bar" on={prefs.bar} onChange={(v) => save('bar', v)} />
      </Row>
      {error && <p className="error" role="alert">{error}</p>}
    </Section>
  );
}
