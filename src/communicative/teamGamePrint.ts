import type { ActivityConfig } from './model';
import { crosswordOf, livesOf, sideOf, slotCells, wordOf, type GameKind } from './gameModel';
import { givenCells } from './teamGames';
import type { ActivityPrintOptions, ActivityPrintPiece } from './print';
import type { PairPrintKit } from './pairPrint';

// Paper versions of back to the board, paired crossword and hangman, in the worksheet house style
// (team-games-print.css): Karla labels and numbers, Fraunces for what learners read and write, one accent,
// drawn answer space, mm and pt only. A hangman word never prints; a crossword half prints only on its own sheet.

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const chunks = <T,>(items: T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, n) => items.slice(n * size, (n + 1) * size));

/** The empty gallows, for learners to draw the figure on. */
const gallows = '<svg class="pa-tg-gallows" viewBox="0 0 60 56" aria-hidden="true"><path d="M6 53h30M14 53V5h26v6"/></svg>';

export function printTeamGame(c: ActivityConfig, o: ActivityPrintOptions, k: PairPrintKit): ActivityPrintPiece[] {
  switch (c.kind as GameKind) {
    case 'backToBoard': {
      // The word list for whoever runs the board, with a column to tick, and a points table.
      const teams = Object.values(c.settings.teamNames ?? {});
      const names = c.settings.teamScoring && teams.length ? teams : ['Team 1', 'Team 2'];
      const size = c.items.some(item => item.picture?.src) ? 12 : 16;
      return chunks(c.items, size).map((group, page) => ({ ...k.piece(`<div class="pa-pair-sheet pa-tg-sheet">
        <div class="pa-pair-head"><span class="pa-label">Word list</span><span class="pa-soft">Keep this list away from the guesser.</span></div>
        <table class="pa-tg-words"><thead><tr><th class="n"></th><th>Word</th><th class="w">Guessed</th><th class="w">Skipped</th></tr></thead><tbody>${group.map((item, n) => `<tr><td class="n">${page * size + n + 1}</td><td class="s">${k.picture(item, o)}${esc(wordOf(item) || item.picture?.alt)}</td><td class="w"><i class="pa-tick-box"></i></td><td class="w"><i class="pa-tick-box"></i></td></tr>`).join('')}</tbody></table>
        ${page === 0 ? `<h3 class="pa-pair-h">Points</h3><div class="pa-tg-points">${names.map(name => `<div><span class="pa-label">${esc(name)}</span><span class="pa-tg-tally"></span></div>`).join('')}</div>` : ''}
      </div>`, 'Word list'), teacher: true }));
    }
    case 'pairedCrossword': {
      // Two sheets: learner A's grid has the across words written in, learner B's the down words.
      const { rows, cols, slots } = crosswordOf(c.items), words = Object.fromEntries(c.items.map(i => [i.id, wordOf(i)]));
      if (!slots.length) return [];
      const cell = Math.min(9, 150 / Math.max(1, cols), 130 / Math.max(1, rows)).toFixed(2);
      const numbers = new Map<string, number>();
      for (const slot of slots) numbers.set(`${slot.row},${slot.col}`, slot.n);
      const inGrid = new Set(slots.flatMap(slotCells));
      return (['a', 'b'] as const).map(role => {
        const given = givenCells({ rows, cols, slots }, role, words), mine = sideOf(role), theirs = role === 'a' ? 'down' : 'across';
        // A table with collapsed borders, so every line between squares prints once, at the same weight.
        const grid = `<table class="pa-tg-grid" style="--pa-cell:${cell}mm"><tbody>${Array.from({ length: rows }, (_, r) => `<tr>${Array.from({ length: cols }, (_, col) => {
          const key = `${r},${col}`;
          if (!inGrid.has(key)) return '<td class="off"></td>';
          const n = numbers.get(key);
          return `<td class="on">${n ? `<i>${n}</i>` : ''}${given[key] ? `<b>${esc(given[key])}</b>` : ''}</td>`;
        }).join('')}</tr>`).join('')}</tbody></table>`;
        const own = slots.filter(s => s.dir === mine).sort((x, y) => x.n - y.n).map(s => { const item = c.items.find(i => i.id === s.item); return `<li><span class="n">${s.n}</span><div><b>${esc(words[s.item])}</b>${item?.clue?.trim() ? ` <span>${esc(item.clue)}</span>` : ''}</div></li>`; }).join('');
        const other = slots.filter(s => s.dir !== mine).sort((x, y) => x.n - y.n).map(s => `<li><span class="n">${s.n}</span><div>${s.len} letters</div></li>`).join('');
        return { ...k.piece(`<div class="pa-pair-sheet pa-tg-sheet pa-tg-cross">
          <div class="pa-pair-head"><span class="pa-role"><b>${role.toUpperCase()}</b>${mine === 'across' ? 'Across words' : 'Down words'}</span><span class="pa-label">Name</span><span class="pa-pair-name"></span></div>
          <p class="pa-pair-rule">Your ${mine} words are in the grid. Explain each one to your partner without saying it. Then listen, and write in your partner’s ${theirs} words.</p>
          ${grid}
          <div class="pa-tg-clues"><section><h3 class="pa-pair-h">Your words: ${mine}</h3><ol>${own}</ol></section><section><h3 class="pa-pair-h">Your partner’s words: ${theirs}</h3><ol>${other}</ol></section></div>
        </div>`, 'Paired crossword'), letter: role.toUpperCase() };
      });
    }
    case 'hangman': {
      // One panel for each word: the gallows, a dash for each letter, the clue and the letters tried.
      const lives = livesOf(c);
      const panel = (n: number) => {
        const item = c.items[n], word = wordOf(item).normalize('NFC');
        const dashes = [...word].map(ch => ch === ' ' ? '<span class="gap"></span>' : /\p{L}/u.test(ch) ? '<span class="dash"></span>' : `<span class="mark">${esc(ch)}</span>`).join('');
        return `<section class="pa-tg-hang"><span class="pa-chip">${n + 1}</span>${gallows}<div><div class="pa-tg-dashes">${dashes}</div>
          ${item.clue?.trim() ? `<p class="pa-tg-clue"><span class="pa-label">Clue</span> ${esc(item.clue)}</p>` : ''}${k.picture(item, o)}
          <p class="pa-tg-tried"><span class="pa-label">Letters tried</span><span class="pa-answer-line"></span></p></div></section>`;
      };
      return chunks(c.items.map((_, n) => n), c.items.some(item => item.picture?.src) ? 4 : 5).map(group => k.piece(`<div class="pa-pair-sheet pa-tg-sheet"><p class="pa-pair-rule">Guess a letter at a time. Each wrong letter adds a line to the drawing. You have ${lives} wrong guesses for each word.</p>${group.map(panel).join('')}</div>`, 'Hangman'));
    }
  }
  return [];
}
