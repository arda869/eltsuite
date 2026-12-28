import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { playUrl, type ToSay } from '../lib/aiVoice';
import { useSay } from '../lib/useSay';
import './say-button.css';

// Everything that is listened to with a press: a word on a card, a definition, a notebook entry. It shows that the
// sound is on its way, stops when it is pressed again, and says so when the sound can't be had (aiVoice.ts).

export const SpeakerIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);

/** own: a recording of somebody's own, which is played instead of the AI voice. icon: the speaker's size, or none. */
export function SayButton({ what, own, rate, icon = 14, children, className = '', onClick, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'what'> & { what: ToSay; own?: string; rate?: number; icon?: number | null; children?: ReactNode }) {
  const { now, press, stop } = useSay();
  return (
    <button type="button" {...rest} className={`${className} say-b${now ? ' is-' + now : ''}`.trim()} aria-busy={now === 'getting' || undefined}
      onClick={(e) => {
        onClick?.(e);
        if (now) return stop();
        void (async () => { if (!own || (await playUrl(own, rate)) === 'failed') await press(what, { rate }); })();
      }}>
      {icon !== null && (now === 'getting' ? <span className="say-wait" style={{ width: icon, height: icon }} aria-hidden="true" /> : <SpeakerIcon size={icon} />)}
      {children}
    </button>
  );
}
