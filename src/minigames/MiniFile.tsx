import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { FileName } from '../components/FileName';
import { SaveState, type SaveStatus } from '../components/SaveState';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { ToolRowContext } from '../editor/toolRow';
import { db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { MiniOptions, MiniWords } from './MiniFields';
import { miniNeeds } from './needs';
import { AddToLesson } from '../tools/AddToLesson';
import { MiniLink } from './MiniLink';
import { MiniPlayer } from './MiniPlayer';
import { MiniSoundFields } from './MiniSoundFields';
import type { Into } from '../tools/model';
import { namedBySamples, samplesLeft, sureOfSamples, theirs } from './samples';
import { lookOf, madeOf, MINI_SETTINGS, miniTab, newMini, playable, type MiniGame } from './model';
import { pictureOf } from './worlds';
import { MAKING_GAME, OfflineGame, useOfflineGame } from '../offline/OfflineGame';
import { PhoneFoot, usePhone } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import './mini-file.css';

// A minigame's page: the game large in the middle, its words and settings on the right. It saves on its own.
// The file's name is the game's title, so there is one of them.

const MiniTools = lazy(() => import('./MiniTools'));
type Tab = 'words' | 'game' | 'link';
/** Whatever was kept, made whole. */
const whole = (m?: Partial<MiniGame>): MiniGame => ({ ...newMini(), ...m, settings: { ...MINI_SETTINGS, ...m?.settings } });

export function MiniFile({ d, title, canEdit, uid, linkAsked = 0, offlineAsked = 0, adding = false, onAdded = () => {}, into, onTitle, onRename }: { /** From a class's Add menu: that class already. */ into?: Into;  d: SharedDoc; title: string; canEdit: boolean; uid: string; /** Goes up each time Share a link to play is chosen in the bar. */ linkAsked?: number; /** The same for Download offline game. */ offlineAsked?: number; /** Add to a lesson was chosen in the bar. */ adding?: boolean; onAdded?: () => void; onTitle: (t: string) => void; onRename?: (t: string) => Promise<unknown> }) {
  const [local, setLocal] = useState<MiniGame | null>(null);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [tab, setTab] = useState<Tab>('words');
  const [row, setRow] = useState<HTMLElement | null>(null);
  const panels = usePanels('ll.miniPanels', 1100), phone = usePhone();
  const game = local ?? whole(d.mini);

  // ---- saving: a moment after the last change, and at once on leaving
  const waiting = useRef<MiniGame | null>(null), timer = useRef(0), run = useRef(0);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const g = waiting.current;
    if (!g) return;
    const mine = ++run.current;
    try {
      await updateDoc(doc(db, 'sharedDocs', d.id), { mini: { ...g, title: '' }, updatedAt: serverTimestamp() });
      if (waiting.current === g) { waiting.current = null; setStatus('saved'); setLocal((l) => (l === g ? null : l)); }
    } catch {
      if (mine === run.current) setStatus('problem');
    }
  }, [d.id]);
  const unname = async () => { for (let n = 1; onRename && n < 100; n++) { try { return await onRename('Untitled minigame' + (n > 1 ? ` (${n})` : '')); } catch (e) { if (!/already a file called/.test((e as Error).message)) return; } } };
  const change = (g: MiniGame) => {
    // The name came with the sample words. When the last of them has gone, so has it, unless the teacher gave it one.
    if (samplesLeft(game) && !samplesLeft(g) && g.items !== game.items && namedBySamples(game, title)) void unname();
    waiting.current = g;
    setLocal(g);
    setStatus('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 600);
  };
  useEffect(() => {
    const leave = () => void save();
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, [save]);

  // ---- the game on show follows a moment behind, so typing a word doesn't start it again at every letter
  const now = JSON.stringify({ game: game.game, items: playable(game.items, game.game), settings: game.settings, look: game.look, sounds: game.sounds });
  const [shown, setShown] = useState(now);
  useEffect(() => { const t = window.setTimeout(() => setShown(now), 700); return () => window.clearTimeout(t); }, [now]);
  const play = { title, ...(JSON.parse(shown) as Omit<MiniGame, 'title'>) };
  const needs = miniNeeds(play), what = madeOf(game.game);
  const space = 'doc:' + d.id;
  const toWords = (tries = 20) => {
    setTab('words');
    if (!panels.right) panels.toggleRight();
    window.setTimeout(() => {
      const boxes = [...document.querySelectorAll<HTMLElement>('.mini-pair [data-part]')];
      if (!boxes.length && tries) { toWords(tries - 1); return; }
      (boxes.find((b) => !b.textContent?.trim()) ?? boxes[0])?.focus();
    }, 60);
  };

  // Only the game's owner has a link to give.
  const mine = canEdit && d.owner === uid;
  useEffect(() => { if (linkAsked && mine) { setTab('link'); if (!panels.right) panels.toggleRight(); } }, [linkAsked]); // eslint-disable-line react-hooks/exhaustive-deps

  const sure = async (ok: string) => {
    if (!samplesLeft(game)) return true;
    if (!(await sureOfSamples(game, ok))) { toWords(); return false; }
    change(theirs(game));
    return true;
  };
  // The game as it stands here, with changes that aren’t saved yet.
  const offline = useOfflineGame(), source = () => ({ title, space, mini: game });
  useEffect(() => { if (offlineAsked) void offline.download(source()); }, [offlineAsked]); // eslint-disable-line react-hooks/exhaustive-deps

  // A lesson gets the game as it stands here. Sample words are asked about first.
  const [placing, setPlacing] = useState(false), asked = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    if (!adding) return setPlacing(false);
    let on = true;
    // Asked once: React runs this twice in development when Add to a class was pressed before the game was here.
    asked.current ??= sure('Add it').finally(() => { asked.current = null; });
    void asked.current.then((ok) => { if (!on) return; if (ok) setPlacing(true); else onAdded(); });
    return () => void (on = false);
  }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps

  const stage = (
    <div className="mini-room">
      {canEdit && <SaveState className="mini-unsaved" status={status}>We couldn’t save your changes. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>}
      {offline.making && <p className="mini-making" role="status">{MAKING_GAME}</p>}
      <div className="mini-stage" role="region" aria-label="The game">
        {needs ? (
          <div className="mini-still"><img src={pictureOf(play.game, lookOf(play))} alt="" />
            <div className="mini-needs">
              <strong>{canEdit ? `Add your ${what} to play` : `This game has no ${what} yet`}</strong>
              <span>{canEdit ? needs : `You can play when the owner adds some ${what}.`}</span>
              {canEdit && <button type="button" className="btn primary" onClick={() => toWords()}>Add {what}</button>}
            </div>
          </div>
        ) : <MiniPlayer key={shown} game={play} fill space={space} />}
      </div>
    </div>
  );
  if (!canEdit) return <div className="mini-file side-pane-shell">{stage}</div>;
  return (
    <ToolRowContext.Provider value={row}><div className="mini-file side-pane-shell">
      <Suspense fallback={<div className="lesson-tools-row mini-tools-row" />}><MiniTools row={setRow} /></Suspense>
      <SidePaneLayout panels={panels} label="Game settings" sheet="58dvh" tabs={[['words', miniTab(game.game)], ['game', 'Game'], ...(mine ? [['link', 'Link'] as [Tab, string]] : [])]} tab={tab} onTab={setTab}
        pane={tab === 'words' ? <><MiniWords game={game} onChange={change} space={space} /><MiniSoundFields game={game} onChange={change} space={space} /></> : tab === 'link' && mine ? <><MiniLink place={{ docId: d.id }} uid={uid} title={title} game={game.game} needs={miniNeeds(game)} sure={() => sure('Turn on the link')} before={save} />{!phone && <section className="mini-offline" aria-label="Offline game"><h3>Offline game</h3><OfflineGame game={source} /></section>}</> : (
          <MiniOptions game={game} onChange={change} first={onRename && (
            <div className="field"><span>Title</span><FileName className="mini-title" label="Title of the game" value={title} onType={onTitle} onSave={onRename} /></div>
          )} />
        )}>
        {stage}
      </SidePaneLayout>
      {phone && <PhoneFoot label="This game"><button type="button" className="btn primary" aria-haspopup="dialog" onClick={panels.toggleRight}><UiIcon name="settings" size={20} /> Game settings</button></PhoneFoot>}
      {placing && <AddToLesson d={{ ...d, title: title.trim(), mini: game }} lack={miniNeeds(game)} into={into} onClose={onAdded} />}
    </div></ToolRowContext.Provider>
  );
}
