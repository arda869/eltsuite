// @ts-expect-error the server's own file, plain JavaScript
import { NotSetUp } from '../../functions/pronunciation/not-set-up.js';
import { wordsOf } from '../../functions/pronunciation/areas.js';

// A stand-in for the speech service. sessionStorage `mockSay`: nothing (not set up), 'good' (every word clear) or 'short'
// (“leave” said like “live”).
const SOUNDS: Record<string, string[]> = { they: ['dh', 'ey'], live: ['l', 'ih', 'v'], near: ['n', 'iy', 'r'], the: ['dh', 'ax'], station: ['s', 't', 'ey', 'sh', 'ax', 'n'], but: ['b', 'ah', 't'], leave: ['l', 'iy', 'v'], early: ['er', 'l', 'iy'] };
const LONG = new Set(['iy', 'ey', 'er']);
export const mockSpeech = async () => {
  const mode = sessionStorage.getItem('mockSay');
  if (!mode) throw new NotSetUp();
  return { name: 'stand-in', async assess({ text }: { text: string }) {
    let t = 0.3;
    const words = wordsOf(text).map(({ word }) => {
      if (word === 'but') t += 0.4; // a pause at the comma
      const start = t, sounds = (SOUNDS[word] ?? word.split('')).map((expected) => {
        const short = mode === 'short' && word === 'leave' && expected === 'iy', from = t;
        t += short ? 0.1 : LONG.has(expected) ? 0.18 : 0.09;
        return { expected, heard: short ? 'ih' : word === 'they' && expected === 'dh' ? 'd' : expected, confidence: 0.95, start: from, end: t };
      });
      return { word, start, end: t, confidence: 0.95, sounds };
    });
    return { service: 'stand-in', seconds: t, words };
  } };
};
