import { useEffect, useState } from 'react';
import { inApp } from './whichApp';

// True while a media query matches, for example a phone-sized screen.
export function useMedia(q: string) {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    f();
    return () => m.removeEventListener('change', f);
  }, [q]);
  return on;
}
// Phones, upright or on their side: teaching, marking and messages work; building lessons waits for a larger screen.
// This is the one place that says what a phone is. In CSS it is html[data-phone] (lib/viewport.ts keeps it).
export const PHONE = '(max-width: 640px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)';
export const usePhone = () => useMedia(PHONE);
export const onPhone = () => window.matchMedia(PHONE).matches;
/** What to call it in a sentence for a learner: “saved on this phone”. */
export const thisDevice = () => (onPhone() ? 'phone' : 'device');
/** Words that say where the settings are: beside the page on a computer, in a sheet on a phone. */
export const settingsWords = (words: string) => (onPhone() ? words.replace(/ in the settings on the right/g, ' in the settings').replace(/The settings are on the right/g, 'Open its settings').replace(/ on the right/g, ' in the settings') : words);
/** Our iPhone and iPad apps and a phone's installed app have no tabs, so nothing there offers one. In a phone's browser they are there. */
export const hasTabs = () => !inApp() && !(window.matchMedia(PHONE).matches && (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true));
// Narrower than this, a document's tabs and comments are panels over the page (a phone or an upright tablet).
export const NARROW = '(max-width: 860px)';
