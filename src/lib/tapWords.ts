import { byTouch } from './touch';

/** A line that says what to click, as it is said to a finger: “Tap to turn it over.” Every such line on a screen goes
    through here (or is written both ways); a tip that only a mouse shows doesn't. */
export const tapWords = (words: string) => (byTouch() ? words.replace(/\bClick/g, 'Tap').replace(/\bclick/g, 'tap').replace(/\b([Dd])rag (?=round|across|on the page)/g, (_, d) => `${d === 'D' ? 'D' : 'd'}raw `) : words);
