import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { bareText } from '../../functions/cantonese/jyutping.js';
import { useMedia } from '../lib/useMedia';
import { addPhrases, change, fill, linesOf, speak, splitStudy, useBook, type Phrase } from './data';
import { useProgress } from '../flash/study';
import { Log, StudiesContext, useStudies } from './log';
import { Choice } from './parts';
import { AddBox, PhraseList, type OnAdd } from './PhraseList';
import { PhrasePage } from './PhrasePage';
import type { Kind } from './plan';
import { Practice } from './Practice';
import { Progress } from './Progress';
import { SettingsPage } from './SettingsPage';
import { useSheet } from './sheet';
import type { Side } from './spacing';
import { Numbers } from './Numbers';
import './cantonese.css';

// Cantonese: the owner's own app for learning spoken Cantonese. Only the owner's account opens it (main.tsx, firestore.rules
// and functions/cantonese each check by themselves). A phrase has its own page: on a computer beside the list, on a phone over it.

export function CantonesePage() {
  const { user } = useAuth(), uid = user!.uid, [log, setLog] = useState<Log | null>(null);
  const say = useSide(uid, 'say'), hear = useSide(uid, 'hear'), read = useSide(uid, 'read'), [split, setSplit] = useState(false);
  useEffect(() => { const l = new Log(uid); setLog(l); return () => l.close(); }, [uid]);
  // With no connection it goes on with what the device has, and the old record is taken over the next time.
  useEffect(() => { let on = true; splitStudy(uid).catch((e) => console.error(e)).finally(() => { if (on) setSplit(true); }); return () => { on = false; }; }, [uid]);
  const studies = useMemo(() => (log && split ? { log, say, hear, read } : null), [log, split, say, hear, read]);
  return studies && <StudiesContext.Provider value={studies}><Cantonese uid={uid} /></StudiesContext.Provider>;
}
const useSide = (uid: string, side: Side) => useProgress(`cantonese-${side}`, useMemo(() => ({ path: ['cantonese', uid, 'study', side] }), [uid, side]));

type Place = 'phrases' | 'stats' | 'settings';
function Cantonese({ uid }: { uid: string }) {
  const { log } = useStudies(), book = useBook(uid), { phrases, settings } = book, [at, setAt] = useSearchParams(), wide = useMedia('(min-width: 1000px)');
  const open = phrases.find((p) => p.id === at.get('p')) ?? null, [problem, setProblem] = useState(''), sheet = useSheet(uid, book.ready ? settings.sheet ?? null : null), tags = useMemo(() => [...new Set(phrases.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b)), [phrases]);
  const place: Place = at.has('stats') ? 'stats' : at.has('settings') ? 'settings' : 'phrases', practise = at.get('practise') as Kind | 'numbers' | null, tag = tags.includes(at.get('tag') ?? '') ? at.get('tag')! : '';
  const turnTo = (to: Place) => setAt(to === 'phrases' ? {} : { [to]: '' });
  // What was done goes to the sheet when the app is left, and after a practice.
  useEffect(() => { log.onAway = () => { if (log.lines) sheet.write(); }; return () => { log.onAway = () => {}; }; }, [log, sheet]);
  const go = (id: string | null) => setAt((was) => { const n = new URLSearchParams(was); if (id) n.set('p', id); else n.delete('p'); return n; }, { replace: wide && !!at.get('p') });
  const lost = book.ready && !!at.get('p') && !open;
  useEffect(() => { if (lost) go(null); }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps

  // The AI fills in what is new, and then its sound is made, one after the other. What was left from another time is taken up again.
  const busy = useRef(false), tried = useRef(new Set<string>());
  useEffect(() => {
    const wait = phrases.filter((p) => p.state === 'waiting' && !tried.current.has(p.id)).slice(0, 20).map((p) => p.id);
    if (!wait.length || busy.current) return;
    busy.current = true; wait.forEach((id) => tried.current.add(id));
    void (async () => {
      try {
        const { data } = await fill({ phrases: wait });
        busy.current = false; setProblem('');
        for (const id of data.done) await speak({ phrase: id, ...(settings.voice ? { voice: settings.voice } : {}) }).catch((e) => console.error(e));
      } catch (e) { console.error(e); busy.current = false; setProblem('We couldn’t fill in your phrases just now. They are saved.'); }
    })();
  }, [phrases, settings.voice]);
  const again = (ids: string[]) => { ids.forEach((id) => tried.current.delete(id)); setProblem(''); void Promise.all(ids.map((id) => change(uid, id, { state: 'waiting', problem: '' }))).catch((e) => console.error(e)); };
  const add: OnAdd = async (typed, tagged, anyway) => {
    const { fresh, have } = anyway ? { fresh: [typed.trim().slice(0, 160)], have: [] } : linesOf(typed, phrases), ids = fresh.length ? await addPhrases(uid, fresh, { tags: tagged, learn: settings.learn ?? false }) : [];
    if (ids.length === 1 && wide) go(ids[0]);
    return { ids, have };
  };

  const tabs = <Choice label="Cantonese" className="cy-places" value={place} onChange={turnTo} options={[{ v: 'phrases', label: 'Phrases' }, { v: 'stats', label: 'Progress' }, { v: 'settings', label: 'Settings' }]} />;
  const list = (
    <div className="cy-list">
      {tabs}
      <AddBox tags={tags} tag={tag} onAdd={add} onOpen={go} onTagged={(ids) => void Promise.all(ids.map((id) => { const p = phrases.find((x) => x.id === id); return p && change(uid, id, { tags: [...new Set([...p.tags, tag])] }); })).catch((e) => console.error(e))} onAll={() => setAt(wide && at.get('p') ? { p: at.get('p')! } : {})} />
      {problem && <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-link" onClick={() => again(phrases.filter((p) => p.state === 'waiting').map((p) => p.id))}>Try again</button></p>}
      <PhraseList uid={uid} book={book} tags={tags} tag={tag} onTag={(t) => setAt((was) => { const n = new URLSearchParams(was); if (t) n.set('tag', t); else n.delete('tag'); return n; }, { replace: true })} open={wide ? open?.id ?? null : null} onOpen={go} onNumbers={() => setAt(tag ? { practise: 'numbers', tag } : { practise: 'numbers' })} onPractise={(kind) => setAt(tag ? { practise: kind, tag } : { practise: kind })} />
    </div>
  );
  const page = (p: Phrase) => <PhrasePage key={p.id} uid={uid} p={p} settings={settings} tags={tags} phrases={phrases} twin={phrases.find((x) => x.id !== p.id && !!p.text && bareText(x.text) === bareText(p.text)) ?? null} onOpen={go} onGone={() => go(null)} onAgain={() => again([p.id])} />;
  const over = practise || (!wide && open);
  return (
    <div className={'shell cy' + (wide ? ' is-wide' : '')}>
      {over ? <TopBar title={practise === 'numbers' ? 'Numbers by ear' : practise ? 'Practise' : 'Phrase'} path={[{ label: 'Cantonese', to: '/cantonese' }]} file /> : <TopBar />}
      <PageFrame kind="plain" label="Cantonese">
        {!book.ready ? <p className="cy-quiet">{book.failed ? 'We couldn’t open your phrases. Check your connection and open this page again.' : 'One moment…'}</p>
          : practise === 'numbers' ? <Numbers uid={uid} settings={settings} onDone={() => setAt(tag ? { tag } : {})} onOver={sheet.write} />
          : practise ? <Practice uid={uid} book={book} tag={tag} kind={practise} onDone={() => setAt(tag ? { tag } : {})} onOver={sheet.write} />
            : place === 'stats' ? <div className="cy-list is-wide">{tabs}<Progress uid={uid} book={book} onOpen={(id) => setAt({ p: id })} /></div>
              : place === 'settings' ? <div className="cy-list">{tabs}<SettingsPage uid={uid} book={book} sheet={sheet} /></div>
                : wide ? <div className="cy-two">{list}<div className="cy-side">{open ? page(open) : <p className="cy-quiet is-tall">{phrases.length ? 'Choose a phrase to hear it and say it.' : 'Your first phrase will open here.'}</p>}</div></div>
                  : open ? page(open) : list}
      </PageFrame>
    </div>
  );
}
