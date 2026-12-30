import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { drafts, mayHaveDrafts } from '../../media/draftStore';
import { placeOf } from './recorder';

const NONE = new Set<string>();
/** The chats with a voice note made on this device and not sent. Looked at again as a chat opens or closes. */
export function useKeptVoices(uid?: string): Set<string> {
  const [now, setNow] = useState(NONE), { key } = useLocation();
  useEffect(() => {
    if (!uid) return setNow(NONE);
    let here = true;
    const look = () => void (mayHaveDrafts() ? drafts.placesOfTakes(uid) : Promise.resolve([])).then((all) => {
      const from = placeOf('');
      if (here) setNow(new Set(all.filter((x) => x.startsWith(from)).map((x) => x.slice(from.length))));
    }, () => {});
    const t = window.setTimeout(look, 300); // the one being made is kept a moment after its chat closes
    window.addEventListener('elt:kept-voice', look);
    return () => { here = false; window.clearTimeout(t); window.removeEventListener('elt:kept-voice', look); };
  }, [uid, key]);
  return now;
}
