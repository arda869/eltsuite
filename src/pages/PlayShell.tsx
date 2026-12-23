import type { CSSProperties, ReactNode } from 'react';
import { Wordmark } from '../components/Wordmark';
import { strongAccent } from '../lib/lessonStyle';
import { creditWords, type Credit } from '../lib/credit';
import './play.css';

// What a printed QR code opens, on any phone, without signing in. At the foot it says whose work it is, in the
// words at the foot of the worksheet.
export function PlayShell({ accent, credit, children }: { accent: string; credit?: Credit; children: ReactNode }) {
  const hex = /^[0-9a-f]{6}$/i.test(accent) ? '#' + accent : '';
  const words = credit && creditWords(credit);
  return (
    <div className="play-page pl" style={hex ? ({ ['--accent' as string]: hex, ['--pl-fill' as string]: strongAccent(hex), ['--accent-text' as string]: `color-mix(in srgb, ${strongAccent(hex)} 75%, var(--ink))` } as CSSProperties) : undefined}>
      <header className="pl-top"><Wordmark /></header>
      <main className="play-main">{children}</main>
      {words && <footer className="pl-foot"><b>{words.by}</b><p>{words.note}</p></footer>}
    </div>
  );
}
