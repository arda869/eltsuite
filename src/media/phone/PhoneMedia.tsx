import { useCallback, useEffect, useRef, useState } from 'react';
import { moreRef, openMore, type MenuItem } from '../../components/ContextMenu';
import { Loader } from '../../components/Loader';
import { RowSwipe } from '../../components/phone';
import { UiIcon } from '../../components/UiIcon';
import { showToast } from '../../components/Window';
import { ago } from '../../lib/activity';
import { FileLink } from '../../lib/openFile';
import { saveScript } from '../../editor/MediaNode';
import { drafts, type KeptTake } from '../draftStore';
import { KeptTakes } from '../keptTakes';
import { Stuck, type Why } from '../keeper';
import { NOT_KEPT } from '../unsavedWork';
import { keepSound, nameSound, LEFT, makeSound, whenFree, WHERE, writeScript } from './takes';
import { dayName, firstWords } from '../../lib/recordingName';
import './phone-media.css';

// Media Editor on a phone: Record, then your recordings and videos. Tap a recording and it plays. The rest is behind See all.

type Row = { id: string; video: boolean; to: string; name: string; who: string; long: string; at: number };
export function PhoneMedia({ uid, list, menu, onRecord, onMake, onAll }: { uid: string; list: Row[] | null; menu: (id: string) => MenuItem[]; onRecord: () => void; /** The other ways to start. */ onMake: () => void; onAll: () => void }) {
  return (
    <div className="pm-home">
      <button type="button" className="pm-big" onClick={onRecord}><i aria-hidden="true" /><span>Record</span></button>
      <button type="button" className="btn pm-else" onClick={onMake}>Make something else</button>
      <LeftTakes uid={uid} />
      <div className="pm-head"><h2>Recordings and videos</h2><button type="button" onClick={onAll}>See all</button></div>
      {!list ? <Loader label="Opening Media Editor" /> : list.length ? (
        <div className="pm-rows">
          <RowSwipe menu={menu} />
          <ul>{list.slice(0, 20).map((r) => (
            <li key={r.id} data-row={r.id} data-menu-row>
              <FileLink to={r.to}>
                <i aria-hidden="true">{r.video ? <UiIcon name="video" size={22} /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a.9.9 0 0 0 1.4.8l10-6.8a.9.9 0 0 0 0-1.6l-10-6.8a.9.9 0 0 0-1.4.8z" /></svg>}</i>
                <span><b>{r.name}</b><small>{[r.long, r.at ? ago(r.at) : '', r.who && `From ${r.who}`].filter(Boolean).join(' · ')}</small></span>
              </FileLink>
              <button type="button" ref={moreRef(() => menu(r.id))} className="af-more" aria-label={`More for ${r.name}`} aria-haspopup="menu" onClick={(e) => openMore(e.currentTarget, menu(r.id))}><UiIcon name="more" size={22} /></button>
            </li>
          ))}</ul>
        </div>
      ) : <p className="pm-none">No recordings or videos yet. Press Record to make a recording.</p>}
    </div>
  );
}

// A recording that was cut short, or that couldn’t go up, is put in My Files here, by itself. Only one that still can’t
// be is shown, with what to do about it.
function LeftTakes({ uid }: { uid: string }) {
  const [left, setLeft] = useState<{ take: KeptTake; why: Why | 'unread' }[]>([]), alive = useRef(true), busy = useRef(new Set<string>());
  const put = useCallback((t: KeptTake) => {
    if (busy.current.has(t.id)) return;
    busy.current.add(t.id);
    const say = (why: Why | 'unread' | null) => { if (alive.current) setLeft((l) => [...l.filter((x) => x.take.id !== t.id), ...(why ? [{ take: t, why }] : [])]); };
    void whenFree(t.id, async () => {
      // The page that had it may have finished it, or thrown it away, or added to it.
      const take = (await drafts.takes(uid, WHERE)).find((x) => x.id === t.id);
      if (!take) return say(null);
      let made;
      try { made = await makeSound(take.blob); } catch { return say('unread'); }
      try {
        const kept = await keepSound(uid, take, made, take.name);
        say(null);
        showToast(`“${kept.name}” is in My Files.`);
        void writeScript(made).then(async (lines) => {
          if (!lines.length) return;
          await saveScript(uid, 'user:' + uid, kept.mediaId, kept.archiveId, lines);
          const words = take.name === dayName(take.at) && firstWords(lines); // nobody has typed a name
          if (words) await nameSound(uid, kept.archiveId, words, true);
        }).catch(() => {});
      } catch (e) { say(e instanceof Stuck ? e.why : 'failed'); }
    }).catch(() => {}).finally(() => busy.current.delete(t.id));
  }, [uid]);
  useEffect(() => {
    alive.current = true;
    const look = () => void drafts.takes(uid, WHERE).then((l) => { if (alive.current) l.forEach(put); }).catch(() => {});
    look();
    window.addEventListener(LEFT, look); window.addEventListener('online', look);
    return () => { alive.current = false; window.removeEventListener(LEFT, look); window.removeEventListener('online', look); };
  }, [uid, put]);
  return <KeptTakes list={left.map((x) => x.take)} again={put}
    say={(t) => { const why = left.find((x) => x.take.id === t.id)!.why; return why === 'unread' ? 'We couldn’t hear anything in this recording.' : why === 'used' ? '' : NOT_KEPT[why]; }}
    drop={(t) => { setLeft((l) => l.filter((x) => x.take.id !== t.id)); void drafts.dropTake(t).catch(() => {}); }} />;
}
