import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { useMedia } from '../lib/useMedia';
import { addPhrases, change, fill, linesOf, speak, useBook, type Phrase } from './data';
import { AddBox, PhraseList } from './PhraseList';
import { PhrasePage } from './PhrasePage';
import './cantonese.css';

// Cantonese: the owner's own app for learning spoken Cantonese. Only the owner's account opens it (main.tsx, firestore.rules
// and functions/cantonese each check by themselves). A phrase has its own page: on a computer beside the list, on a phone over it.

export function CantonesePage() {
  const { user } = useAuth(), uid = user!.uid, book = useBook(uid), { phrases, settings } = book, [at, setAt] = useSearchParams(), wide = useMedia('(min-width: 1000px)');
  const open = phrases.find((p) => p.id === at.get('p')) ?? null, [problem, setProblem] = useState(''), tags = useMemo(() => [...new Set(phrases.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b)), [phrases]);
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
  const add = async (typed: string, tagged: string[]) => {
    const { fresh, again } = linesOf(typed, phrases);
    if (fresh.length) { const ids = await addPhrases(uid, fresh, { tags: tagged, learn: settings.learn ?? false }); if (ids.length === 1 && wide) go(ids[0]); }
    return { added: fresh.length, again };
  };

  const list = (
    <div className="cy-list">
      <AddBox tags={tags} onAdd={add} />
      {problem && <p className="cy-says is-off" role="alert">{problem} <button type="button" className="cy-link" onClick={() => again(phrases.filter((p) => p.state === 'waiting').map((p) => p.id))}>Try again</button></p>}
      <PhraseList book={book} tags={tags} open={open?.id ?? null} onOpen={go} />
    </div>
  );
  const page = (p: Phrase) => <PhrasePage key={p.id} uid={uid} p={p} settings={settings} tags={tags} onGone={() => go(null)} onAgain={() => again([p.id])} />;
  return (
    <div className={'shell cy' + (wide ? ' is-wide' : '')}>
      {!wide && open ? <TopBar title="Phrase" path={[{ label: 'Cantonese', to: '/cantonese' }]} file /> : <TopBar />}
      <PageFrame kind="plain" label="Cantonese">
        {!book.ready ? <p className="cy-quiet">{book.failed ? 'We couldn’t open your phrases. Check your connection and open this page again.' : 'One moment…'}</p>
          : wide ? <div className="cy-two">{list}<div className="cy-side">{open ? page(open) : <p className="cy-quiet is-tall">{phrases.length ? 'Choose a phrase to hear it and say it.' : 'Your first phrase will open here.'}</p>}</div></div>
            : open ? page(open) : list}
      </PageFrame>
    </div>
  );
}
