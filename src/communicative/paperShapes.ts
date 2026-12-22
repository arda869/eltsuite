// Shared by the paper worksheet (print.ts) and the screen (GuessChart.tsx), so the two cannot drift apart.
// The things to write on in Guess my answers: our own set of paper shapes, drawn as outlines in a 66 × 46 box.
// Each has a clear place to write; n is where its number stands.
export const PAPER_SHAPES: { art: string; n: [number, number]; tilt: number }[] = [
  { art: '<path d="M4 4H62V34L53 43H4Z"/><path d="M62 34H53V43"/>', n: [10, 10], tilt: -2 }, // a note
  { art: '<rect x="2" y="4" width="62" height="39" rx="2"/><path class="q" d="M2 14H64"/>', n: [8.5, 9], tilt: 1.5 }, // a card
  { art: '<path d="M2 23.5 15 4H63V43H15Z"/><circle cx="11" cy="23.5" r="2.4"/><path class="q" d="M9.5 22Q-1 12 5 2"/>', n: [21, 11], tilt: -1.5 }, // a tag
  { art: '<rect x="3" y="6" width="60" height="37" rx="2"/><path d="M3 14H63"/><path class="b" d="M11 2.500V9M22 2.500V9M33 2.500V9M44 2.500V9M55 2.500V9"/>', n: [9.5, 20.5], tilt: 1.5 }, // a pad
  { art: '<ellipse cx="33" cy="23.5" rx="31" ry="20.5"/><ellipse class="q" cx="33" cy="23.5" rx="28.4" ry="18"/>', n: [11, 10], tilt: 0 }, // a round label
  { art: '<path d="M3 4H63V39L58 43 53 39 48 43 43 39 38 43 33 39 28 43 23 39 18 43 13 39 8 43 3 39Z"/>', n: [9, 10], tilt: -1.5 }, // a torn slip
  { art: '<path d="M2 5H64V18a5.5 5.5 0 0 0 0 11V42H2V29a5.5 5.5 0 0 0 0-11Z"/><path class="q" d="M55 7V40"/>', n: [8.5, 11], tilt: 1.5 }, // a ticket
  { art: '<rect x="2" y="4" width="62" height="39" rx="2"/><path d="M2.6 5 33 16 63.4 5"/>', n: [8.5, 18], tilt: -1.5 }, // an envelope
];
/** What to write, as a short thing (“a place you’d love to visit”), whatever words the teacher started with. */
export const thingToWrite = (title: string) => title.trim().replace(/^(please\s+)?write\s+(down\s+)?/i, '').replace(/[.]\s*$/, '');
