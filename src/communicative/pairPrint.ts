import { plainText, type ActivityConfig, type ActivityItem } from './model';
import { budgetOf, isEvidence, type PairKind } from './pairModel';
import type { ActivityPrintOptions, ActivityPrintPiece } from './print';
import { isGameKind } from './gameModel';
import { printTeamGame } from './teamGamePrint';

// Paper versions of sealed bids, compare two accounts, find your partner and case conference, in the
// worksheet house style (pair-print.css): Karla labels, Fraunces learner text, one accent, drawn answer space.
// Nothing here prints an answer: verdicts and corrections stay with the teacher.

export type PairPrintKit = {
  piece: (html: string, label: string, cutout?: boolean) => ActivityPrintPiece;
  card: (content: string, cls?: string, label?: string) => string;
  grid: (cards: string[], cols: number) => string;
  picture: (item: ActivityItem, o: ActivityPrintOptions) => string;
  text: (item: ActivityItem, o: ActivityPrintOptions) => string;
  shuffle: <T>(items: T[]) => T[];
};
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const lines = (n: number) => `<div class="pa-summary-lines pa-pair-lines">${'<span></span>'.repeat(n)}</div>`;
const chunks = <T,>(items: T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, n) => items.slice(n * size, (n + 1) * size));

export function printPairActivity(c: ActivityConfig, o: ActivityPrintOptions, k: PairPrintKit): ActivityPrintPiece[] {
  if (isGameKind(c.kind)) return printTeamGame(c, o, k);
  switch (c.kind as PairKind) {
    case 'sealedBids': {
      // One budget sheet for each team: the sentences, a bid, what was paid and what is left.
      const budget = budgetOf(c), sheets = Math.max(1, Math.min(40, c.settings.printCards ?? 4));
      const rows = c.items.map((item, n) => `<tr><td class="n">${n + 1}</td><td class="s">${k.picture(item, o)}${k.text(item, o)}</td><td class="w"></td><td class="w"></td><td class="w"></td></tr>`).join('');
      const sheet = `<div class="pa-pair-sheet">
        <div class="pa-pair-head"><span class="pa-label">Team</span><span class="pa-pair-name"></span><span class="pa-label">Opening balance</span><span class="pa-chip">${budget}</span></div>
        <p class="pa-pair-rule">You have ${budget} points. Buy the sentences you think are correct. Write a whole number for each bid, or 0 to pass. Keep your bid covered until your teacher reveals all the bids.</p>
        <table class="pa-pair-budget"><thead><tr><th class="n">Lot</th><th>Sentence</th><th class="w">Bid</th><th class="w">Paid</th><th class="w">Left</th></tr></thead><tbody>${rows}</tbody></table>
        <h3 class="pa-pair-h">Check your purchases</h3>
        <p class="pa-pair-rule">The highest bid buys the sentence. A tie goes to the team that bid first. Each correct sentence you buy earns one star.</p>
        <p class="pa-pair-rule">Choose an incorrect sentence you bought. Write it correctly.</p>${lines(2)}
        <p class="pa-pair-stars"><span class="pa-label">Stars earned</span><span class="pa-answer-line"></span></p>
      </div>`;
      return [{ ...k.piece(sheet, 'Team budget sheet'), copies: sheets }];
    }
    case 'compareAccounts': {
      // Two note sheets: each partner writes their own account, then compares.
      return ['A', 'B'].map(letter => ({ ...k.piece(`<div class="pa-pair-sheet pa-pair-account">
        <div class="pa-pair-head"><span class="pa-role"><b>${letter}</b>Your account</span><span class="pa-label">Name</span><span class="pa-pair-name"></span></div>
        <p class="pa-pair-rule">Answer on your own. Don’t show your partner.</p>
        <ol class="pa-pair-questions">${c.items.map((item, n) => `<li><span class="n">${n + 1}</span><div>${k.picture(item, o)}<p>${k.text(item, o)}</p>${lines(2)}</div></li>`).join('')}</ol>
        <p class="pa-pair-rule">Now compare your answers with your partner. Underline everything that is different.</p>
      </div>`, 'Compare two accounts'), letter }));
    }
    case 'findPartner': {
      // Cut-out cards: every half on its own card, mixed up.
      const halves = k.shuffle(c.items.flatMap(item => [
        k.card(`${k.picture(item, o)}<span>${k.text(item, o)}</span>`, 'pa-pair-half'),
        k.card(`${item.matchPicture?.src ? k.picture({ ...item, picture: item.matchPicture }, o) : ''}<span>${esc(item.match)}</span>`, 'pa-pair-half'),
      ]));
      return chunks(halves, 15).map(group => k.piece(k.grid(group, 3), 'Partner cards', true));
    }
    case 'caseConference': {
      const evidence = c.items.filter(isEvidence), roles = c.items.filter(item => !isEvidence(item)), options = c.settings.caseOptions ?? [];
      const question = c.settings.caseQuestion ? `<p class="pa-pair-question">${esc(c.settings.caseQuestion)}</p>` : '';
      const evidenceSheet = k.piece(`<div class="pa-pair-sheet">${question}<span class="pa-label">Evidence for everyone</span>${evidence.map(item => `<section class="pa-pair-evidence">${item.title && item.title !== plainText(item.content) ? `<h3>${esc(item.title)}</h3>` : ''}${k.picture(item, o)}<div>${esc(plainText(item.content))}</div></section>`).join('')}</div>`, 'Evidence');
      const roleCards = chunks(roles, 4).map(group => k.piece(k.grid(group.map(item => k.card(`<span class="pa-role">Role</span><h3>${esc(item.title)}</h3>${k.picture(item, o)}<div class="pa-cue-text">${esc(plainText(item.content))}</div><p class="pa-soft">Keep your role to yourself. Use it in the discussion.</p>`, 'pa-cue pa-pair-role')), 2), 'Role cards', true));
      const record = k.piece(`<div class="pa-pair-sheet pa-pair-record">
        <h3 class="pa-pair-h">Our decision</h3>${question}
        ${options.length ? `<ul class="pa-pair-options">${options.map(option => `<li><i class="pa-tick-box"></i>${esc(option)}</li>`).join('')}</ul>` : lines(1)}
        <h3 class="pa-pair-h">Our reasons</h3>${lines(5)}
        <h3 class="pa-pair-h">Who agrees</h3>
        <ul class="pa-pair-agree">${Array.from({ length: 5 }, () => '<li><span class="pa-pair-name"></span><i class="pa-tick-box"></i></li>').join('')}</ul>
      </div>`, 'Record sheet');
      return [evidenceSheet, ...roleCards, record];
    }
  }
  return [];
}
