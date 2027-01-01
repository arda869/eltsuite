import { tr } from '../lib/terms';
import { useState, type ReactNode } from 'react';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { PCheck, PField, PFold, PHint, PSeg, PSelect } from '../editor/ElementPanel';
import { useEditorClass } from '../editor/context';
import { useElementChoice, type ElementProps } from '../editor/elementKinds';
import { applyGridAt, cardPos, fishRename, putCards, putFishSets, removeCardsAt, removeFishSet, setPictureAt } from './activityEdits';
import { FISH_EXAMPLES } from './examples';
import { counterLabel } from './counters';
import { fishHow, FISH_SETS, fishSets } from './goFish';
import { fishArt } from './fishPictures';
import { isGrid } from './gridgame/game';
import { GridComputer, GridSettings } from './gridgame/GridSettings';
import { GRID_SETS, setCards, setSettings } from './gridgame/sentences';
import { askedFor, howMany, type HowMany } from '../lib/nounPhrase';
import { GoFishComputer, GoFishSettings } from './GoFishSettings';
import { PictureDialog } from '../editor/Picture';
import { ActivityPictureSettings } from './ActivityPictureSettings';
import { useLessonMode } from '../lib/lessonModeContext';
import { playsOnScreen } from '../lib/lessonMode';
import { ActivitySettingsMain, ActivitySettingsMore, moreLine } from './ActivitySettings';
import { addPartLabel, askActivity, choosePart, FIXED_KINDS, mazeOwnsItems, ONE_CARD_KINDS, partNoun, textColumns, useChosenPart, useIdeaCount } from './activityParts';
import { BoardPanel } from './BoardPanel';
import { cellPicture, ItemGrid, gridColumns, richColumns, type GridColumn } from './ItemGrid';
import { moveChild } from './moveChild';
import { ownTitle } from './richFields';
import { WordRows } from './WordRows';
import { OfflineGame } from '../offline/OfflineGame';
import { TABLE_GAMES } from '../offline/tableGames';
import { changeWithUndo } from '../editor/rowKeys';
import { configFromNode, isBlankMaze, RETIRED_KINDS, RETIRED_NOTE, versionLetter, type ActivityConfig, type ActivityItem, type ActivitySettings } from './model';
import { savedSettings, wayOfSettings } from './way';
import { SpotPanel } from './SpotPanel';
import { useActivityHalf, useTaskInteraction } from './wayContext';

// The edit window of an activity that is edited on its own look (ActivityTyping.tsx), in the one edit window
// (src/editor/ElementBar.tsx): the chosen part first, then the whole activity, More settings, and everything
// as a list. The board game keeps its own (BoardPanel.tsx), built the same way.

const up = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Fields that hold a sentence: a box that shows all of it. */
const SENTENCES: Partial<Record<ActivityConfig['kind'], string[]>> = { opinion: ['title'], sealedBids: ['title', 'correction', 'note'], compareAccounts: ['title'], logicGrid: ['title'], passWrite: ['title'], guessChart: ['title'], pairedCrossword: ['clue'], hangman: ['clue'], formFill: ['question'], findPartner: ['title', 'match'] };
/** Kinds that show words alone, wherever they are played: a picture on one of these would never be seen. */
const WORDS_ONLY = ['passWrite', 'snap'];

/** Columns that hold several words: how each list is named, and what one of its rows is. */
const LIST_COLUMNS: Record<string, (kind: string) => { label: string; add: string; name: string; most?: number; placeholder?: string; join: string; split: RegExp }> = {
  options: kind => (kind === 'snap'
    ? { label: 'Cards that match it', add: 'Add a matching card', name: 'matching card', placeholder: 'take care of', join: '; ', split: /;|\n/ }
    : { label: kind === 'survey' ? 'Answers' : 'Options', add: kind === 'survey' ? 'Add an answer' : 'Add an option', name: kind === 'survey' ? 'answer' : 'option', join: '; ', split: /;|\n/ }),
  taboo: () => ({ label: 'Taboo words', add: 'Add a word', name: 'taboo word', most: 5, join: ', ', split: /,|;|\n/ }),
  accepted: () => ({ label: 'Answer key (optional)', add: 'Add another right answer', name: 'right answer', join: ' | ', split: /\|/ }),
};

export function CommunicativePanel(props: ElementProps) {
  return props.node.attrs.kind === 'board' ? <BoardPanel {...props} /> : <ActivityPanel {...props} />;
}

/** A form field with options to choose from. */
const choiceField = (item: ActivityItem) => item.fieldKind === 'tick' || item.fieldKind === 'choice';
/** The right answer of a form field with options: the options to tick, never a code between them. An answer from before
 * that is no longer one of the options stays, and says so. Several sets of right tick boxes keep a box a row. */
function RightOptions({ item, set }: { item: ActivityItem; set: (accepted: string[]) => void }) {
  const tick = item.fieldKind === 'tick', options = item.options ?? [], now = item.accepted ?? [];
  const right = tick ? (now[0] ?? '').split(';').map(x => x.trim()).filter(Boolean) : now, same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const gone = right.filter(x => !options.some(o => same(o, x)));
  const put = (option: string, on: boolean) => { const next = on ? [...right, option] : right.filter(x => !same(x, option)); set(tick ? (next.length ? [next.join('; ')] : []) : next); };
  return <div className="el-field" role="group" aria-label="Right answer (optional)"><span className="el-label" aria-hidden="true">Right answer (optional)</span>
    {[...options, ...gone].map((o, i) => <PCheck key={i + o} on={right.some(x => same(x, o))} set={on => put(o, on)}>{i < options.length ? o : `${o} (no longer an option)`}</PCheck>)}</div>;
}

/** Whether a field of a card has something to set now: a correct version is for a sentence that is wrong. */
const wanted = (c: ActivityConfig, item: ActivityItem, key: string) => (c.kind === 'sealedBids' && key === 'correction' ? item.verdict === 'incorrect' || !!item.correction?.trim()
  : c.kind === 'formFill' && key === 'options' ? choiceField(item) || !!item.options?.length : true);

function ActivityPanel({ editor, node, pos, update }: ElementProps) {
  const c = configFromNode(node.toJSON(), useTaskInteraction());
  const s = c.settings, way = wayOfSettings(c.kind, s);
  const { classId, taskTitle } = useEditorClass(), half = useActivityHalf();
  const set = (patch: Partial<ActivitySettings>) => update({ settings: savedSettings({ ...s, ...patch }, { ...node.attrs.settings, ...patch }) });
  const chosen = useChosenPart(c.id);
  // “Add a card” and “Try it” are the element's choices (elementsMore.tsx): the small bar shows the same two.
  const choice = useElementChoice();
  const onScreen = playsOnScreen(useLessonMode() ?? 'online');
  const [more, setMore] = useState(false), [list, setList] = useState(false);
  const cols = gridColumns(c.kind), words = textColumns(c.kind), main = words[0];
  const noun = partNoun(c.kind), nouns = partNoun(c.kind, true), fixed = FIXED_KINDS.includes(c.kind), noMaze = isBlankMaze(c), made = mazeOwnsItems(c);
  // Nothing chosen: the first one with no words yet, which has nothing on the look to click, so a new activity can be filled from here.
  const blank = main ? c.items.findIndex(it => !main.get(it).trim() && !it.special) : -1;
  const n = fixed || noMaze ? null : chosen && chosen.row < c.items.length ? chosen.row : ONE_CARD_KINDS.includes(c.kind) && c.items.length ? 0 : blank >= 0 ? blank : null;
  const item = n === null ? undefined : c.items[n];
  const fish = c.kind === 'goFish', sets = fish ? fishSets(c.items) : [], [pictureOpen, setPictureOpen] = useState(false);
  const cell = (row: number, key: string, value: string) => applyGridAt(editor, pos, c.kind, fish && key === 'match' ? fishRename(c.items, row, value) : [{ row, key, value }], 0);
  const attrs = (row: number, patch: Record<string, unknown>) => { const at = cardPos(editor, pos, row); if (at !== null) editor.commands.command(({ tr }) => { tr.setNodeMarkup(at, undefined, { ...node.child(row).attrs, ...patch }); return true; }); };
  const remove = (row: number) => { if (removeCardsAt(editor, pos, [row])) choosePart(c.id, c.items.length > 1 ? { row: Math.max(0, Math.min(row, c.items.length - 2)), key: main?.key ?? 'title' } : null); };
  // Where a card's title is its own name, the table shows it as it is saved.
  const gridItems = ownTitle(c.kind) ? c.items.map((it, i) => ({ ...it, title: String(node.child(i).attrs.title ?? '') })) : c.items;
  // The list has room for two columns of words; a card's other fields are under “This card”.
  const listCols = richColumns(c.kind, gridColumns(c.kind)).filter(col => !col.options && col.key !== 'move').slice(0, 2);
  // The fields that can have a picture: each has it under the card's words. One that is there already is never hidden.
  const pictures = fish ? [] : richColumns(c.kind, cols).filter(col => col.picture && (!WORDS_ONLY.includes(c.kind) || !!item && !!cellPicture(col, item)));
  if (!fish && !pictures.length && item?.picture?.src && main) pictures.push({ ...main, picture: 'picture' });
  const ideaCount = useIdeaCount(c.id);
  const settings = { c, way, saved: node.attrs.settings, set, updateAttributes: update };
  /** One field of the chosen card: a choice, a list with a box a row, or its words. */
  const field = (col: GridColumn, it: ActivityItem, row: number): ReactNode => {
    const id = `${it.id}:${col.key}`, value = col.get(it);
    if (col.key === 'move' || !wanted(c, it, col.key)) return null;
    if (col.options) {
      // A choice of two or three is there to press; “Choose…” is only a way to say that nothing is chosen yet.
      const choices = col.options.filter(o => o.label !== 'Choose…').map(o => [o.value, o.label] as const);
      return choices.length <= 3 && choices.every(([, l]) => l.length < 12) ? <PSeg key={id} label={col.label} value={value} options={choices} set={v => cell(row, col.key, v)} /> : <PSelect key={id} label={col.label} value={value} options={choices} set={v => cell(row, col.key, v)} />;
    }
    if (c.kind === 'formFill' && col.key === 'accepted' && choiceField(it) && (it.accepted?.length ?? 0) < (it.fieldKind === 'tick' ? 2 : 99)) return it.options?.length ? <RightOptions key={id} item={it} set={accepted => attrs(row, { accepted })} /> : null;
    const several = LIST_COLUMNS[col.key]?.(c.kind);
    if (several) { const { join, split, ...say } = several; return <WordRows key={id} {...say} words={value.split(split).map(x => x.trim()).filter(Boolean)} set={next => cell(row, col.key, next.join(join))} />; }
    if (col.key === 'useful') return <PField key={id} label={col.label} area value={value.split(' · ').join('\n')} placeholder="Phrases to use, one on each line" set={v => cell(row, col.key, v)} />;
    if (c.kind === 'counters' && it.special && col.key === 'title') return <PField key={id} label="Extra words (optional)" value={/^(start|finish)$/i.test(value.trim()) ? '' : value} placeholder={it.special === 'start' ? 'Everyone starts here' : 'The first player here wins'} set={v => cell(row, 'title', v || counterLabel({ ...it, title: '' }))} />;
    if (SENTENCES[c.kind]?.includes(col.key)) return <PField key={id} label={col.label} area rows={2} value={value} placeholder={col.placeholder} set={v => cell(row, col.key, v.replace(/\s*\n\s*/g, ' '))} />;
    return <PField key={id} label={fish && col.key === 'match' ? 'Family name' : col.label} value={value} placeholder={col.placeholder} area={col.key === 'text'} set={v => cell(row, col.key, v)} />;
  };
  return (
    <>
      {RETIRED_KINDS.includes(c.kind) && <PHint>{RETIRED_NOTE}</PHint>}
      {item && n !== null && (
        <section className="el-sec ca-panel-part" aria-label={`This ${noun}`}>
          <div className="ca-panel-which">
            <h4 className="el-sec-title">{c.kind === 'cue' && c.items.length > 1 ? `Card ${versionLetter(n)} (${n + 1} of ${c.items.length})` : `This ${noun}${c.items.length > 1 ? ` (${n + 1} of ${c.items.length})` : ''}`}</h4>
            {c.items.length > 1 && <span role="group" aria-label={`Choose another ${noun}`}>
              <button type="button" className="ne-btn" aria-label={`The ${noun} before`} disabled={n <= 0} onClick={() => choosePart(c.id, { row: n - 1, key: main?.key ?? 'title' })}><Chevron className="ca-chev-before" /></button>
              <button type="button" className="ne-btn" aria-label={`The next ${noun}`} disabled={n >= c.items.length - 1} onClick={() => choosePart(c.id, { row: n + 1, key: main?.key ?? 'title' })}><Chevron className="ca-chev-next" /></button>
            </span>}
          </div>
          <div className="el-sec-body">
            {cols.map(col => field(col, item, n))}
            {c.kind === 'formFill' && <>
              <PField label="Hint under it (optional)" value={item.question ?? ''} set={v => cell(n, 'question', v)} />
              <PCheck on={item.required !== false} set={required => attrs(n, { required })}>Required field</PCheck>
              <PCheck on={!!item.fullWidth} set={fullWidth => attrs(n, { fullWidth })}>Use the full width</PCheck></>}
            {c.kind === 'snap' && <PHint>A group with one card matches nothing.</PHint>}
            {fish && item.title.trim() && <label className="el-field"><span className="el-label">Learners ask for</span><NSelect aria-label="Learners ask for" value={fishHow(item)} onChange={e => attrs(n, { howMany: e.target.value as HowMany === howMany(item.title) ? '' : e.target.value })}>{(['one', 'many', 'mass'] as const).map(h => <option key={h} value={h}>{askedFor(item.title, h)}{h === 'one' ? ' (one)' : h === 'many' ? ' (more than one)' : ' (you can’t count it)'}</option>)}</NSelect></label>}
            {fish && (
              <div className="ca-panel-acts">
                <button type="button" className="ne-btn" onClick={() => (item.picture?.src ? setPictureAt(editor, pos, n, 'picture', undefined as ActivityItem['picture']) : setPictureOpen(true))}>{item.picture?.src ? 'Remove the picture' : fishArt(item) ? 'Use another picture' : 'Add a picture'}</button>
                {!fishArt(item) && item.title.trim() && <PHint>We don’t have a drawing for “{item.title}”. Add a picture, or learners will see the word.</PHint>}
                {pictureOpen && <PictureDialog classId={classId} onClose={() => setPictureOpen(false)} pick={{ title: `Add a picture to “${item.title || 'this card'}”`, options: null, onPick: (src, about) => { setPictureAt(editor, pos, n, 'picture', { src, alt: about.alt || item.title, fit: 'contain' }); setPictureOpen(false); } }} />}
              </div>
            )}
            {pictures.map(col => <ActivityPictureSettings key={item.id + col.picture} label={pictures.length < 2 ? 'Picture' : col.picture === 'picture' ? 'Picture on the card' : 'Picture on the matching half'} picture={cellPicture(col, item)} about={col.get(item)} onChange={picture => setPictureAt(editor, pos, n, col.picture!, picture)} />)}
            {c.kind === 'cue' && <PHint>{c.items.length > 1 ? `Versions ${c.items.map((_, i) => versionLetter(i)).join(', ')}. Each learner in a group gets a different card.` : 'One card, the same for everyone. If you add a version, each learner in a group gets a different one.'}</PHint>}
            {c.kind === 'opinion' && c.items.length > 1 && <PHint>On screen, learners see the first statement. On paper they get all of them.</PHint>}
            <div className="ca-panel-acts">
              {choice(addPartLabel(c.kind))}
              {fish && sets.length > FISH_SETS.min && <button type="button" className="ne-btn ca-panel-remove" onClick={() => changeWithUndo(editor, 'Family removed.', () => { if (removeFishSet(editor, pos, c.items, n)) choosePart(c.id, null); })}>Remove this family</button>}
              {!fish && !made && c.items.length > 1 && <button type="button" className="ne-btn ca-panel-remove" onClick={() => remove(n)}>Remove this {noun}</button>}
            </div>
          </div>
        </section>
      )}
      {c.kind === 'spot' && <SpotPanel c={c} half={half} editor={editor} pos={pos} set={set} />}
      {c.kind !== 'spot' && <section className="el-sec ca-panel-all" aria-label="The whole activity">
        <h4 className="el-sec-title">{c.kind === 'speaking' ? 'The timer' : 'The whole activity'}</h4>
        <div className="el-sec-body ca-panel-settings">
          {made && <div className="ca-panel-acts">{choice(noMaze ? 'Make the maze' : 'Change the maze')}</div>}
          <ActivitySettingsMain {...settings} />
          {c.kind === 'languageMaze' && !made && <div className="ca-panel-acts"><button type="button" className="ne-btn" onClick={() => askActivity(editor, pos, 'maze')}>Make a new maze in three steps</button></div>}
          {fish && <><GoFishSettings config={c} update={set} onExample={id => { const x = FISH_EXAMPLES.find(e => e.id === id); if (x) changeWithUndo(editor, `“${x.name}” has replaced your families.`, () => { putFishSets(editor, pos, x.cards); choosePart(c.id, null); }); }} /><GoFishComputer config={c} update={set} /></>}
          {isGrid(c.kind) && <><GridSettings config={c} update={set} onExample={id => { const x = GRID_SETS.find(e => e.id === id); if (x) changeWithUndo(editor, `“${x.name}” has replaced your headings.`, () => { putCards(editor, pos, setCards(x), setSettings(x)); choosePart(c.id, null); }); }} /><GridComputer config={c} update={set} /></>}
          {!fixed && !noMaze && (!item || c.kind === 'findPartner') && <PHint>Click any {noun} on the activity to type on it.</PHint>}
          {/* Everything on the small bar is here too, with no part chosen as well. */}
          {!item && choice(addPartLabel(c.kind)) && <div className="ca-panel-acts">{choice(addPartLabel(c.kind))}</div>}
        </div>
      </section>}
      <section className="el-sec el-sec-more ca-fold" aria-label="More settings">
        <button type="button" className="el-more-toggle el-fold-top" aria-expanded={more} onClick={() => setMore(v => !v)}><Chevron side open={more} /><b>More settings</b><small>{moreLine(c.kind, onScreen)}</small></button>
        {more && <div className="el-sec-body ca-panel-settings"><ActivitySettingsMore {...settings} /></div>}
      </section>
      {/* A timer once had a prompt of its own. Nothing shows it now, but its words are kept. */}
      {c.kind === 'speaking' && c.items.some(it => cols.some(col => col.get(it).trim())) && (
        <PFold title="Prompt" now="Learners don’t see the prompt" name="timer-prompt">{c.items.map((it, row) => cols.map(col => field(col, it, row)))}</PFold>
      )}
      {main && !made && !fixed && (
        <section className={'el-sec el-sec-more ca-fold ca-panel-list' + (list ? ' is-open' : '')} data-cols={listCols.length}>
          <button type="button" className="el-more-toggle el-fold-top" aria-haspopup="dialog" aria-expanded={list} onClick={() => setList(v => !v)}><UiIcon name="viewList" size={16} /><b>{c.items.length === 1 ? `See the 1 ${noun} as a list` : `See all ${c.items.length} ${nouns} as a list`}</b></button>
          {/* The list needs more room than the tab has: it opens in a window of its own, over the page. */}
          {list && (
            <Window title={c.items.length === 1 ? `The 1 ${noun}` : `All ${c.items.length} ${nouns}`} kicker="Everything as a list" size="lg" onClose={() => setList(false)} className="ca-list-win" bodyClassName="ca-list-body" initial={'.ig [data-cell="0:0"]'}
              note="Type in any line, or paste a list or a table to add many at once." actions={<button type="button" className="btn primary" onClick={() => setList(false)}>Done</button>}>
              <ItemGrid columns={listCols} items={gridItems} noun={noun} letters={c.kind === 'cue' && c.items.length > 1} label={up(nouns)}
                onChange={(changes, addRows) => applyGridAt(editor, pos, c.kind, changes, addRows)}
                onRemove={rows => changeWithUndo(editor, rows.length > 1 ? 'Rows removed.' : 'Row removed.', () => { removeCardsAt(editor, pos, rows); })}
                onPicture={(row, key, picture) => setPictureAt(editor, pos, row, key, picture)}
                onMove={(from, to) => moveChild(editor, pos, from, to)} />
            </Window>
          )}
        </section>
      )}
      {TABLE_GAMES[c.kind] && <section className="el-sec" aria-label="Offline game">
        <h4 className="el-sec-title">Offline game</h4>
        <div className="el-sec-body"><OfflineGame alone game={() => ({ title: taskTitle ?? '', space: classId, table: node.toJSON() })} /></div>
      </section>}
      <div className="ca-panel-foot">
        {choice(tr('As a learner'))}
        {choice('See it on paper')}
        {ideaCount > 0 && <button type="button" className="ne-btn ca-panel-ideas" aria-haspopup="dialog" onClick={() => askActivity(editor, pos, 'ideas')}>Ideas from the Resource Hub ({ideaCount})</button>}
      </div>
    </>
  );
}
