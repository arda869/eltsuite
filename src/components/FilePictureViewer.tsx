import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { closePictures, useOpenPictures, type PictureFile } from '../lib/pictures';
import { PictureViewer } from './PictureViewer';
import { UiIcon } from './UiIcon';

// The pictures of My Files, over the page (lib/pictures.ts): only the picture, its name, Download, Share
// for a file of your own, Close and the pictures either side. Nothing is edited here.

const ShareDialog = lazy(() => import('../pages/DocPage').then((m) => ({ default: m.ShareDialog })));

export function FilePictureViewer() {
  const open = useOpenPictures();
  const { pathname, search } = useLocation();
  const here = useRef(pathname + search);
  // Going anywhere else (the browser's Back) closes it.
  useEffect(() => { if (here.current !== pathname + search) { here.current = pathname + search; closePictures(); } }, [pathname, search]);
  return open ? createPortal(<Pictures list={open.list} start={open.at} />, document.body) : null;
}

type Loaded = { url: string; w: number; h: number };

function Pictures({ list, start }: { list: PictureFile[]; start: number }) {
  const { user } = useAuth();
  const [at, setAt] = useState(start);
  const [loaded, setLoaded] = useState<Record<string, Loaded | 'failed'>>({});
  const [again, setAgain] = useState(0);
  const [note, setNote] = useState('');
  const [sharing, setSharing] = useState(false);
  const p = list[at];
  const made = useRef(new Set<string>());
  useEffect(() => () => made.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useEffect(() => {
    if (loaded[p.key] && loaded[p.key] !== 'failed') return;
    let on = true;
    void (async () => {
      try {
        const url = await p.load();
        if (!url) throw new Error('No picture');
        if (p.own) made.current.add(url);
        const im = new Image();
        im.src = url;
        await im.decode().catch(() => new Promise((yes, no) => (im.complete && im.naturalWidth ? yes(0) : no(new Error('Not a picture')))));
        // A drawing (SVG) may have no size of its own.
        if (on) setLoaded((x) => ({ ...x, [p.key]: { url, w: im.naturalWidth || 1200, h: im.naturalHeight || 800 } }));
      } catch {
        if (on) setLoaded((x) => ({ ...x, [p.key]: 'failed' }));
      }
    })();
    return () => void (on = false);
  }, [p, again]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    closePictures();
    // Back to the picture's row, when what was pressed to open it (a menu) has gone.
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const row = document.querySelector<HTMLElement>(`[data-sel="${CSS.escape(list[start].key)}"]`);
      (row?.matches('button, [tabindex]') ? row : row?.querySelector<HTMLElement>('button, a'))?.focus();
    });
  };
  const go = (to: number) => { setNote(''); setAt(to); };
  const now = loaded[p.key];
  const pic = now && now !== 'failed' ? now : null;
  const canShare = !!p.doc && p.doc.owner === user?.uid;
  return (
    <>
      <PictureViewer
        name={p.name}
        label={`Picture: ${p.name}`}
        onClose={close}
        dark={{
          id: p.key,
          size: pic,
          place: list.length > 1 ? `${at + 1} of ${list.length}` : undefined,
          covered: sharing,
          onPrev: at > 0 ? () => go(at - 1) : undefined,
          onNext: at < list.length - 1 ? () => go(at + 1) : undefined,
          message: !now ? <span role="status">One moment…</span> : now === 'failed' ? (
            <>
              <span role="alert">We couldn’t open this picture just now. Check your connection and try again.</span>
              <button type="button" className="btn" onClick={() => { setLoaded(({ [p.key]: _, ...rest }) => rest); setAgain((n) => n + 1); }}>Try again</button>
            </>
          ) : undefined,
          note,
          actions: (
            <>
              <button type="button" className="btn" aria-label="Download" onClick={() => { setNote(''); void p.download().catch(() => setNote('We couldn’t download that picture just now. Check your connection and try again.')); }}><UiIcon name="import" size={16} /><span>Download</span></button>
              {canShare && <button type="button" className="btn" aria-label="Share" onClick={() => setSharing(true)}><UiIcon name={Object.keys(p.doc!.members ?? {}).length || p.doc!.link ? 'groups' : 'lock'} size={15} /><span>Share</span></button>}
            </>
          ),
        }}
      >
        {pic && <img src={pic.url} alt={p.name} draggable={false} />}
      </PictureViewer>
      {sharing && p.doc && <Suspense fallback={null}><ShareDialog d={p.doc} onClose={() => setSharing(false)} /></Suspense>}
    </>
  );
}
