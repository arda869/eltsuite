import { useRef, useState } from 'react';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { Window } from '../components/Window';
import { PField, PHint } from '../editor/ElementPanel';
import { preparePicture } from '../editor/PackNode';
import { useEditorClass } from '../editor/context';
import { useElementChoice, type ElementProps } from '../editor/elementKinds';
import { applyGridAt, cardPos, fishRename, putCards, putFishSets, removeCardsAt, removeFishSet, setPictureAt } from './activityEdits';
import { FISH_EXAMPLES } from './examples';
import { fishHow, FISH_SETS, fishSets } from './goFish';
import { fishArt } from './fishPictures';
import { isGrid } from './gridgame/game';
import { GridComputer, GridSettings } from './gridgame/GridSettings';
import { GRID_SETS, setCards, setSettings } from './gridgame/sentences';
import { askedFor, howMany, type HowMany } from '../lib/nounPhrase';
import { GoFishComputer, GoFishSettings } from './GoFishSettings';
import { PictureDialog } from '../editor/Picture';
import { addPartLabel, askActivity, choosePart, ONE_CARD_KINDS, partNoun, textColumns, useChosenPart, useIdeaCount } from './activityParts';
import { ActivitySettingsFields } from './ActivitySettingsFields';
import { BoardPanel } from './BoardPanel';
import { ItemGrid, gridColumns, richColumns } from './ItemGrid';
import { moveChild } from './moveChild';
import { ownTitle } from './richFields';
import { changeWithUndo } from '../editor/rowKeys';
import { isBlankMaze, configFromNode, versionLetter, type ActivityItem, type ActivitySettings } from './model';
import { PairItemSettings } from './PairActivitySettings';
import { savePrivateActivityPicture } from './privatePictures';
import { savedSettings, wayOfSettings } from './way';
import { useTaskInteraction } from './wayContext';

// The edit window of an activity that is edited on its own look (ActivityTyping.tsx), in the one edit window
// (src/editor/ElementBar.tsx): the chosen part first, then the whole activity, More settings, and everything
// as a list. The board game keeps its own (BoardPanel.tsx), built the same way.

const up = (s: string) => s[0].toUpperCase() + s.slice(1);
const PICTURE_KINDS = ['bingo', 'taboo', 'dominoes', 'memory', 'cue', 'findPartner', 'strips', 'ranking', 'snap', 'goFish', 'speaking'];

export function CommunicativePanel(props: ElementProps) {
  return props.node.attrs.kind === 'board' ? <BoardPanel {...props} /> : <ActivityPanel {...props} />;
}

function ActivityPanel({ editor, node, pos, update }: ElementProps) {
  const c = configFromNode(node.toJSON(), useTaskInteraction());
  const s = c.settings, way = wayOfSettings(c.kind, s);
  const { classId } = useEditorClass();
  const set = (patch: Partial<ActivitySettings>) => update({ settings: savedSettings({ ...s, ...patch }, { ...node.attrs.settings, ...patch }) });
  const chosen = useChosenPart(c.id);
  // “Add a card” and “Try it” are the element's choices (elementsMore.tsx): the small bar shows the same two.
  const choice = useElementChoice();
  const [more, setMore] = useState(false), [list, setList] = useState(false), [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const cols = gridColumns(c.kind), words = textColumns(c.kind), main = words[0];
  const noun = partNoun(c.kind), nouns = partNoun(c.kind, true);
  // Nothing chosen: the first one with no words yet, which has nothing on the look to click, so a new activity can be filled from here.
  const blank = main ? c.items.findIndex(it => !main.get(it).trim()) : -1;
  const n = chosen && chosen.row < c.items.length ? chosen.row : ONE_CARD_KINDS.includes(c.kind) && c.items.length ? 0 : blank >= 0 ? blank : null;
  const item = n === null ? undefined : c.items[n];
  const fish = c.kind === 'goFish', sets = fish ? fishSets(c.items) : [], [pictureOpen, setPictureOpen] = useState(false);
  const cell = (row: number, key: string, value: string) => applyGridAt(editor, pos, c.kind, fish && key === 'match' ? fishRename(c.items, row, value) : [{ row, key, value }], 0);
  const attrs = (row: number, patch: Record<string, unknown>) => { const at = cardPos(editor, pos, row); if (at !== null) editor.commands.command(({ tr }) => { tr.setNodeMarkup(at, undefined, { ...node.child(row).attrs, ...patch }); return true; }); };
  const remove = (row: number) => { if (removeCardsAt(editor, pos, [row])) choosePart(c.id, c.items.length > 1 ? { row: Math.max(0, Math.min(row, c.items.length - 2)), key: main?.key ?? 'title' } : null); };
  const addPicture = async (f?: File) => {
    if (!f || n === null) return;
    if (!classId) { setNote('Save the lesson in a class before adding a picture.'); return; }
    setNote('Uploading…');
    try { setPictureAt(editor, pos, n, 'picture', { src: await savePrivateActivityPicture(classId, await preparePicture(f)), alt: '', fit: 'cover' }); setNote(''); }
    catch { setNote(`We couldn’t add that picture. Try again. Your ${noun} is still here.`); }
  };
  // Where a card's title is its own name, the table shows it as it is saved.
  const gridItems = ownTitle(c.kind) ? c.items.map((it, i) => ({ ...it, title: String(node.child(i).attrs.title ?? '') })) : c.items;
  // The list has room for two columns of words; a card's other fields are under “This card”.
  const listCols = richColumns(c.kind, gridColumns(c.kind)).filter(col => !col.options && col.key !== 'move').slice(0, 2);
  const ideaCount = useIdeaCount(c.id);
  const mazeOwnsItems = c.kind === 'languageMaze' && (!!s.maze || isBlankMaze(c));
  return (
    <>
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
            {cols.map(col => col.options
              ? <label key={col.key} className="el-field"><span className="el-label">{col.label}</span><NSelect value={col.get(item)} onChange={e => cell(n, col.key, e.target.value)}>{col.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</NSelect></label>
              : col.key === 'move' ? null
              : <PField key={`${item.id}:${col.key}`} label={fish && col.key === 'match' ? 'Name of its family' : col.label} value={col.get(item)} placeholder={col.placeholder} area={col.key === 'text' || col.key === 'useful'} set={v => cell(n, col.key, v)} />)}
            <div className="ca-panel-item" data-kind={c.kind}><PairItemSettings c={c} item={item} set={patch => attrs(n, patch)} /></div>
            {fish && item.title.trim() && <label className="el-field"><span className="el-label">Learners ask for</span><NSelect aria-label="Learners ask for" value={fishHow(item)} onChange={e => attrs(n, { howMany: e.target.value as HowMany === howMany(item.title) ? '' : e.target.value })}>{(['one', 'many', 'mass'] as const).map(h => <option key={h} value={h}>{askedFor(item.title, h)}{h === 'one' ? ' (one)' : h === 'many' ? ' (more than one)' : ' (you can’t count it)'}</option>)}</NSelect></label>}
            {PICTURE_KINDS.includes(c.kind) && (
              <div className="ca-panel-acts">
                <button type="button" className="ne-btn" onClick={() => (item.picture?.src ? setPictureAt(editor, pos, n, 'picture', undefined as ActivityItem['picture']) : fish ? setPictureOpen(true) : file.current?.click())}>{item.picture?.src ? 'Remove the picture' : fish && fishArt(item) ? 'Use another picture' : 'Add a picture'}</button>
                {fish && !fishArt(item) && item.title.trim() && <PHint>We don’t have a drawing for “{item.title}”. Add a picture, or learners see the word.</PHint>}
                {pictureOpen && <PictureDialog classId={classId} onClose={() => setPictureOpen(false)} pick={{ title: `Add a picture to “${item.title || 'this card'}”`, options: null, onPick: (src, about) => { setPictureAt(editor, pos, n, 'picture', { src, alt: about.alt || item.title, fit: 'contain' }); setPictureOpen(false); } }} />}
                <input ref={file} type="file" accept="image/*" hidden onChange={e => { void addPicture(e.target.files?.[0]); e.target.value = ''; }} />
              </div>
            )}
            {note && <p className={note.endsWith('…') ? 'el-hint' : 'error small'} role="status">{note}</p>}
            {c.kind === 'cue' && <PHint>{c.items.length > 1 ? `Versions ${c.items.map((_, i) => versionLetter(i)).join(', ')}: each learner in a group gets a different card.` : 'One card, the same for everyone. Add a version and each learner in a group gets a different card.'}</PHint>}
            <div className="ca-panel-acts">
              {choice(addPartLabel(c.kind))}
              {fish && sets.length > FISH_SETS.min && <button type="button" className="ne-btn ca-panel-remove" onClick={() => changeWithUndo(editor, 'Family removed.', () => { if (removeFishSet(editor, pos, c.items, n)) choosePart(c.id, null); })}>Remove this family</button>}
              {!fish && c.items.length > 1 && <button type="button" className="ne-btn ca-panel-remove" onClick={() => remove(n)}>Remove this {noun}</button>}
            </div>
          </div>
        </section>
      )}
      <section className="el-sec ca-panel-all" aria-label="The whole activity">
        <h4 className="el-sec-title">The whole activity</h4>
        <div className="el-sec-body ca-panel-settings">
          <ActivitySettingsFields c={c} way={way} saved={node.attrs.settings} settings={set} updateAttributes={update} mazeOwnsItems={mazeOwnsItems} part="main" />
          {fish && <><GoFishSettings config={c} update={set} onExample={id => { const x = FISH_EXAMPLES.find(e => e.id === id); if (x) changeWithUndo(editor, `“${x.name}” is in place of your families.`, () => { putFishSets(editor, pos, x.cards); choosePart(c.id, null); }); }} /><GoFishComputer config={c} update={set} /></>}
          {isGrid(c.kind) && <><GridSettings config={c} update={set} onExample={id => { const x = GRID_SETS.find(e => e.id === id); if (x) changeWithUndo(editor, `“${x.name}” is in place of your headings.`, () => { putCards(editor, pos, setCards(x), setSettings(x)); choosePart(c.id, null); }); }} /><GridComputer config={c} update={set} /></>}
          {!item && <PHint>Click any {noun} on the activity to type on it.</PHint>}
          {/* Everything on the small bar is here too, with no part chosen as well. */}
          {!item && choice(addPartLabel(c.kind)) && <div className="ca-panel-acts">{choice(addPartLabel(c.kind))}</div>}
        </div>
      </section>
      <section className="el-sec el-sec-more">
        <button type="button" className="el-more-toggle" aria-expanded={more} onClick={() => setMore(v => !v)}>More settings <Chevron open={more} /></button>
        {more && <div className="el-sec-body ca-panel-settings"><ActivitySettingsFields c={c} way={way} saved={node.attrs.settings} settings={set} updateAttributes={update} mazeOwnsItems={mazeOwnsItems} part="more" /></div>}
      </section>
      {main && !mazeOwnsItems && (
        <section className={'el-sec el-sec-more ca-panel-list' + (list ? ' is-open' : '')} data-cols={listCols.length}>
          <button type="button" className="el-more-toggle" aria-haspopup="dialog" aria-expanded={list} onClick={() => setList(v => !v)}>{c.items.length === 1 ? `See the 1 ${noun} as a list` : `See all ${c.items.length} ${nouns} as a list`} <Chevron open={list} /></button>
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
      <div className="ca-panel-foot">
        {choice('Try it')}
        {choice('See it on paper')}
        {ideaCount > 0 && <button type="button" className="ne-btn ca-panel-ideas" aria-haspopup="dialog" onClick={() => askActivity(editor, pos, 'ideas')}>Ideas from the Resource Hub ({ideaCount})</button>}
      </div>
    </>
  );
}
