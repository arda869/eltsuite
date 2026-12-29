import { useEffect, useState, type ReactNode } from 'react';
import { Loader } from './Loader';

// A page whose parts may not move once they show. Words in a stand-in typeface can take a line more than in ours, so
// what is under them jumps when ours arrives. This page waits for it: at most three seconds, as long as a browser
// itself keeps words back, and not at all when it is here already or the device is offline.
const LETTERS = [['Karla', '400'], ['Karla', '500'], ['Karla', '600'], ['Fraunces', '600']];
// document.fonts.check says yes to a typeface still on its way in some browsers, so each one's own state is read.
const here = () => {
  const faces = [...(document.fonts ?? [])];
  return LETTERS.every(([name, weight]) => { const ours = faces.filter((f) => f.family.replace(/["']/g, '') === name && f.weight === weight); return !ours.length || ours.some((f) => f.status === 'loaded'); });
};

export function LettersFirst({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(here);
  useEffect(() => {
    if (ready) return;
    const show = () => setReady(true), late = setTimeout(show, 3000);
    void Promise.allSettled(LETTERS.map(([name, weight]) => document.fonts.load(`${weight} 16px ${name}`))).then(show);
    return () => clearTimeout(late);
  }, [ready]);
  return ready ? <>{children}</> : <Loader full label="" />;
}
