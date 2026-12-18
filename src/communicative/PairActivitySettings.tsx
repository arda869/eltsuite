import { Extension } from '@tiptap/core';
import { useEffect, useState } from 'react';
import { NSelect } from '../components/Select';
import { useLessonMode } from '../lib/lessonModeContext';
import { newId } from '../lib/tasks';
import { plainText, type ActivityConfig, type ActivityItem, type ActivitySettings } from './model';
import { DEFAULT_BUDGET, PAIR_MODES, isPairKind, type PairKind } from './pairModel';
import type { GridColumn } from './ItemGrid';
import { isGameKind } from './gameModel';
import { GAME_DEFAULTS, GameActivitySettings, gameGridColumns, gameNewActivity } from './TeamGameSettings';
import './pair-activities.css';

// The editor's part for sealed bids, compare two accounts, find your partner and case conference:
// their card fields, their settings, the columns of their item grid and a new activity's first cards.

/** Card fields these activities add. Without them the editor would drop a verdict, correction or note. */
export const PairCardAttributes = Extension.create({
  name: 'pairCardAttributes',
  addGlobalAttributes() {
    return [{ types: ['pickCard'], attributes: { verdict: { default: null }, correction: { default: '' }, note: { default: '' }, clue: { default: '' } } }];
  },
});

export const PAIR_DEFAULTS: Record<PairKind, string> = {
  sealedBids: 'Buy the sentences you think are correct. Agree on one bid with your team.',
  compareAccounts: 'Answer the questions on your own. Then compare your accounts with your partner.',
  findPartner: 'Read your card. Walk around and find the learner with the other half.',
  caseConference: 'Read the evidence and your role. Agree on one decision as a group.',
  ...GAME_DEFAULTS,
};

const MODE_LABEL: Record<ActivitySettings['mode'], string> = { class: 'Whole class', groups: 'Pairs or groups', individual: 'Individual learners' };
const MODE_NOTE: Partial<Record<PairKind, string>> = { sealedBids: 'Whole class, bidding in teams or alone', compareAccounts: 'Pairs or groups: each pair compares its own accounts', backToBoard: 'Whole class, one guesser at a time' };

/** A new activity's first cards, ready to fill in. */
export function pairNewActivity<T extends { attrs: Record<string, unknown> & { settings: Record<string, unknown> }; content: unknown[] }>(kind: string, node: T): T {
  if (!isPairKind(kind)) return node;
  if (isGameKind(kind)) return gameNewActivity(kind, node);
  const card = (attrs: Record<string, unknown> = {}) => ({ type: 'pickCard', attrs: { title: '', activityItemId: newId(), ...attrs }, content: [{ type: 'paragraph' }] });
  const settings = { ...node.attrs.settings, mode: PAIR_MODES[kind][0], noCorrectAnswer: kind === 'compareAccounts' || kind === 'caseConference' };
  const content = kind === 'sealedBids' ? Array.from({ length: 6 }, () => card({ verdict: null }))
    : kind === 'compareAccounts' ? Array.from({ length: 4 }, () => card())
    : kind === 'findPartner' ? Array.from({ length: 4 }, () => card({ match: '' }))
    : [card({ cardType: 'evidence', title: 'Evidence' }), ...Array.from({ length: 3 }, (_, n) => card({ cardType: 'role', title: `Role ${n + 1}` }))];
  return { ...node, attrs: { ...node.attrs, settings: { ...settings, ...(kind === 'sealedBids' ? { budget: DEFAULT_BUDGET, printCards: 4 } : {}) } }, content };
}

const text = (key: string, label: string, placeholder = '', width = '1fr'): GridColumn => ({ key, label, placeholder, width, get: i => String((i as Record<string, unknown>)[key] ?? '') });
const main = (label: string, placeholder: string): GridColumn => ({ key: 'title', label, placeholder, width: '1.4fr', get: i => i.title ?? '' });
/** The item grid's columns for these activities. */
export function pairGridColumns(kind: string): GridColumn[] {
  switch (kind as PairKind) {
    case 'sealedBids': return [main('Sentence', 'A sentence learners can buy'), { key: 'verdict', label: 'Is it correct?', width: '150px', options: [{ value: '', label: 'Choose…' }, { value: 'correct', label: 'Correct' }, { value: 'incorrect', label: 'Incorrect' }], get: i => i.verdict ?? '' }, text('correction', 'Correct version', 'For an incorrect sentence', '1.4fr'), text('note', 'Note (optional)', 'Why it is right or wrong')];
    case 'compareAccounts': return [main('Question', 'What time did you meet?')];
    case 'findPartner': return [main('Card', 'First half'), text('match', 'Matching half', 'Second half')];
    case 'caseConference': return [main('Card title', 'For example: Café owner'), { key: 'cardType', label: 'Type', width: '170px', options: [{ value: 'evidence', label: 'Evidence for everyone' }, { value: 'role', label: 'Role' }], get: i => i.cardType === 'evidence' ? 'evidence' : 'role' }, { key: 'text', label: 'Card text', width: '2fr', placeholder: 'What the learner reads', get: i => plainText(i.content) }];
  }
  return gameGridColumns(kind);
}

/** The settings beside the activity in the editor. */
export function PairActivitySettings({ config: c, update }: { config: ActivityConfig; update: (patch: Partial<ActivitySettings>) => void }) {
  const kind = c.kind as PairKind, modes: readonly ActivitySettings['mode'][] = PAIR_MODES[kind], online = useLessonMode() === 'online';
  const [options, setOptions] = useState((c.settings.caseOptions ?? []).join('\n'));
  useEffect(() => setOptions((c.settings.caseOptions ?? []).join('\n')), [c.settings.caseOptions?.join('\n')]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {kind === 'findPartner' && online && <p className="ca-pair-online" role="note"><b>This may not work well online.</b> Learners need to walk around and talk to find their partner. It works best in a classroom.</p>}
    {modes.length > 1 ? <label className="ca-setting">Play with<NSelect value={modes.includes(c.settings.mode) ? c.settings.mode : modes[0]} onChange={e => update({ mode: e.target.value as ActivitySettings['mode'] })}>{modes.map(m => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</NSelect></label>
      : <p className="ca-setting ca-pair-mode"><span>Play with</span><b>{MODE_NOTE[kind] ?? MODE_LABEL[modes[0]]}</b></p>}
    {kind === 'sealedBids' && <>
      <label className="ca-setting">Points for each team<input type="number" min={1} max={100000} step={1} value={c.settings.budget ?? DEFAULT_BUDGET} onChange={e => update({ budget: Number(e.target.value) })} /><small>Every team starts with these points. Learners bid them on the sentences.</small></label>
      <label className="ca-switch"><input type="checkbox" checked={!!c.settings.teamScoring} onChange={e => update({ teamScoring: e.target.checked })} />Bid in teams: use the current groups</label>
      <label className="ca-setting">Budget sheets to print<input type="number" min={1} max={40} value={c.settings.printCards ?? 4} onChange={e => update({ printCards: Number(e.target.value) })} /><small>One for each team.</small></label>
    </>}
    {kind === 'caseConference' && <>
      <label className="ca-setting">The question for each group<input value={c.settings.caseQuestion ?? ''} maxLength={300} placeholder="For example: Who should get the job?" onChange={e => update({ caseQuestion: e.target.value })} /></label>
      <label className="ca-setting">Decisions to choose from (optional)<textarea rows={3} value={options} placeholder={'One on each line, for example:\nHire Maya\nHire Tom'} onChange={e => setOptions(e.target.value)} onBlur={() => update({ caseOptions: options.split('\n').map(x => x.trim()).filter(Boolean) })} /><small>Leave this empty and each group writes its own decision.</small></label>
    </>}
    <GameActivitySettings config={c} update={update} />
  </>;
}

/** More for each card, under the grid. Find your partner uses the shared matching-half fields instead. */
export function PairItemSettings({ c, item, set }: { c: ActivityConfig; item: ActivityItem; set: (patch: Record<string, unknown>) => void }) {
  if (c.kind === 'sealedBids') return <>
    <label>Is it correct?<NSelect value={item.verdict ?? ''} onChange={e => set({ verdict: e.target.value || null })}><option value="">Choose…</option><option value="correct">Correct</option><option value="incorrect">Incorrect</option></NSelect></label>
    {item.verdict === 'incorrect' && <label>Correct version<input value={item.correction ?? ''} onChange={e => set({ correction: e.target.value })} /></label>}
    <label>Note (optional)<input value={item.note ?? ''} onChange={e => set({ note: e.target.value })} /></label>
  </>;
  if (c.kind === 'caseConference') return <label>Card type<NSelect value={item.cardType === 'evidence' ? 'evidence' : 'role'} onChange={e => set({ cardType: e.target.value })}><option value="evidence">Evidence for everyone</option><option value="role">Role: one learner sees it</option></NSelect></label>;
  return null;
}
