import { plainText, type ActivityConfig, type ActivityItem } from './model';
import { budgetOf, isEvidence, type PairKind } from './pairModel';
import type { ActivityPrintOptions, ActivityPrintPiece } from './print';
import { isGameKind } from './gameModel';
import { printTeamGame } from './teamGamePrint';

// Paper versions of sealed bids, compare two accounts, find your partner and case conference, in the
// worksheet house style (print.css): Karla labels, Fraunces learner text, one accent, drawn answer space.
// Nothing here prints an answer: verdicts and corrections stay with the teacher.

export type PairPrintKit = {
  piece: (html: string, label: string, cutout?: boolean) => ActivityPrintPiece;
  card: (content: string, cls?: string) => string;
  grid: (cards: string[], cols: number, tall?: number) => string;
  how: (...steps: string[]) => ActivityPrintPiece;
  picture: (item: ActivityItem, o: ActivityPrintOptions) => string;
  text: (item: ActivityItem, o: ActivityPrintOptions) => string;
  shuffle: <T>(items: T[]) => T[];
};
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const lines = (n: number) => `<div class="pa-summary-lines pa-pair-lines">${'<span></span>'.repeat(n)}</div>`;
// The budget as coins to cross out, when it makes between 8 and 30 of them; else lines to keep count on.
function budgetHtml(budget: number) {
  const coin = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(v => budget % v === 0 && budget / v <= 30 && budget / v >= 8);
  if (coin) return `<div class="pa-budget"><p><b>${budget} points</b>Each coin is ${coin}. Cross them out as you pay.</p><div class="pa-coins" style="--pa-n:${budget / coin > 15 ? Math.ceil(budget / coin / (budget / coin > 24 ? 3 : 2)) : Math.ceil(budget / coin)}">${`<i>${coin}</i>`.repeat(budget / coin)}</div></div>`;
  return `<div class="pa-budget"><p><b>${budget} points</b>Write what you pay and what is left.</p><table class="pa-table pa-ledger"><tr><th>Paid</th>${'<td></td>'.repeat(8)}</tr><tr><th>Left</th>${'<td></td>'.repeat(8)}</tr></table></div>`;
}

export function printPairActivity(c: ActivityConfig, o: ActivityPrintOptions, k: PairPrintKit): ActivityPrintPiece[] {
  if (isGameKind(c.kind)) return printTeamGame(c, o, k);
  switch (c.kind as PairKind) {
    case 'sealedBids': {
      // A bidding paddle for each sentence, with room for the bid and the price, and the team's points.
      const rules = k.how(`Each team has ${budgetOf(c)} points. They buy the sentences they think are correct.`, 'They write a whole number for each bid, or 0 to pass, and keep it covered until you reveal all the bids.', 'The highest bid buys the sentence. A tie goes to the team that bid first. Each correct sentence a team buys earns one star.');
      const paddle = (n: number) => `<svg class="pa-paddle" viewBox="0 0 26 36" aria-hidden="true"><rect x="10.5" y="22" width="5" height="13" rx="2.2"/><circle cx="13" cy="13" r="12"/><circle class="q" cx="13" cy="13" r="9.8"/><text x="13" y="17.3">${n}</text></svg>`;
      if (!o.sheet) return [k.piece(`<table class="pa-table pa-bids"><thead><tr><th></th><th></th><th>Our bid</th><th>We paid</th></tr></thead><tbody>${c.items.map((item, n) => `<tr><td class="n">${n + 1}</td><td>${k.picture(item, o)}${k.text(item, o)}</td><td></td><td></td></tr>`).join('')}</tbody></table>${budgetHtml(budgetOf(c))}`, 'Team budget sheet'), rules];
      return [k.piece(`<div class="pa-auction"><p class="pa-line-label"><span>Team</span><i></i></p><div class="pa-lots">${c.items.map((item, n) => `<section class="pa-lot">${paddle(n + 1)}<div><div class="pa-lot-s">${k.picture(item, o)}${k.text(item, o)}</div><p><span>Our bid</span><span>We paid</span></p></div></section>`).join('')}</div>${budgetHtml(budgetOf(c))}<p class="pa-line-label"><span>Choose a wrong sentence. Write it correctly.</span><i></i></p></div>`, 'Team budget sheet'),
        rules];
    }
    case 'compareAccounts':
      // Two note sheets: each partner writes their own account, then compares.
      return [...['A', 'B'].map(letter => ({ ...k.piece(`<ol class="pa-questions">${c.items.map((item, n) => `<li><b class="n">${n + 1}</b><div>${k.picture(item, o)}<p>${k.text(item, o)}</p>${'<i></i>'.repeat(c.items.length <= 4 ? 3 : c.items.length <= 6 ? 2 : 1)}</div></li>`).join('')}</ol>`, 'Compare two accounts'), letter })),
        k.how('Partners answer on their own and don’t show each other.', 'Then they compare their answers and underline everything that is different.')];
    case 'findPartner': {
      // Cut-out cards: the first halves, then the second halves in other letters and another line, each mixed up.
      const half = (pic: ActivityItem['picture'], item: ActivityItem, words: string, side: string) => k.card(`${pic?.src ? k.picture({ ...item, picture: pic }, o) : ''}<span>${words}</span>`, `pa-pair-half pa-word pa-of-${side}`);
      const first = k.shuffle(c.items).map(item => half(item.picture, item, k.text(item, o), 'a')), second = k.shuffle(c.items).map(item => half(item.matchPicture, item, esc(item.match), 'b'));
      return [k.piece(`<h3 class="pa-group">First halves</h3>${k.grid(first, 3, 52)}`, 'Partner cards', true), k.piece(`<h3 class="pa-group">Second halves</h3>${k.grid(second, 3, 52)}`, 'Partner cards', true)];
    }
    case 'caseConference': {
      const evidence = c.items.filter(isEvidence), roles = c.items.filter(item => !isEvidence(item)), options = c.settings.caseOptions ?? [];
      const question = c.settings.caseQuestion ? `<p class="pa-pair-question">${esc(c.settings.caseQuestion)}</p>` : '';
      const evidenceSheet = k.piece(`<div class="pa-pair-sheet">${question}<span class="pa-label">Evidence for everyone</span>${evidence.map(item => `<section class="pa-pair-evidence">${item.title && item.title !== plainText(item.content) ? `<h3>${esc(item.title)}</h3>` : ''}${k.picture(item, o)}<div>${esc(plainText(item.content))}</div></section>`).join('')}</div>`, 'Evidence');
      const roleCards = roles.length ? [k.piece(k.grid(roles.map((item, n) => k.card(`<header class="pa-role-head"><div><small>Role</small><h3>${esc(item.title)}</h3></div><b class="pa-letter">${String.fromCharCode(65 + n % 26)}</b></header><div class="pa-role-body">${k.picture(item, o)}<div class="pa-role-text"><p>${esc(plainText(item.content))}</p></div></div>`, 'pa-cue pa-pair-role')), 2, 100), 'Role cards', true)] : [];
      // A short case and the group's decision share a worksheet.
      const short = o.sheet && evidence.every(item => !item.picture?.src) && evidence.reduce((n, item) => n + 160 + plainText(item.content).length, c.settings.caseQuestion?.length ?? 0) < 1100;
      const record = k.piece(`<div class="pa-pair-sheet pa-pair-record">
        <h3 class="pa-pair-h">Our decision</h3>${o.sheet && !short ? question : ''}
        ${options.length ? `<ul class="pa-pair-options">${options.map(option => `<li><i class="pa-tick-box"></i>${esc(option)}</li>`).join('')}</ul>` : lines(1)}
        <h3 class="pa-pair-h">Our reasons</h3>${lines(o.sheet ? 10 : 4)}
        <h3 class="pa-pair-h">Who agrees</h3>
        <ul class="pa-pair-agree">${Array.from({ length: 5 }, () => '<li><span class="pa-pair-name"></span><i class="pa-tick-box"></i></li>').join('')}</ul>
      </div>`, 'Record sheet');
      if (short) return [{ ...evidenceSheet, html: evidenceSheet.html.replace(/<\/div>$/, '') + record.html.replace(/^<div[^>]*>/, '') }, ...roleCards, k.how('Learners keep their roles to themselves and use them in the discussion.')];
      return [evidenceSheet, ...roleCards, record, k.how('Learners keep their roles to themselves and use them in the discussion.')];
    }
  }
  return [];
}
