import { useEffect, useState } from 'react';
import { Window } from '../../components/Window';
import { tell } from '../../lib/ask';
import { newSharedDoc, removeSharedDoc } from '../../lib/sharedDocs';
import { saveStart } from '../../lib/fileStore';
import { WordPassword } from './Password';

// A Word file becoming a Collab document: the one window for it, in My Files and on Collab's start page. Several are
// asked about one at a time.
export type WordFile = { f: File; /** The folder it goes in. */ to: string };
type Read = { f: File; lost: string[] | null; html?: string; title?: string; failed?: boolean; locked?: 'ask' | 'busy' | 'wrong' };

export function WordFiles({ files, next, me, onKeep, make, busy, onMade }: {
  files: WordFile[]; /** This one is done with. */ next: () => void; me: { uid: string; name: string } | null;
  /** Keeps the file as it is, where files are kept. */ onKeep?: (x: WordFile) => void;
  make: boolean; /** What is happening, in a few words; '' when it is over. */ busy: (says: string) => void; /** The last one is made. */ onMade: (id: string) => void;
}) {
  const [word, setWord] = useState<Read | null>(null), asked = files[0];
  // `file` is what was chosen; `data` is what to read: the same file, or what was inside it once its password is given.
  const read = (file: File, data: Blob) => {
    void Promise.all([import('../../lib/docxImport'), import('./start')]).then(async ([{ docxToHtml, NeedsPassword }, { packStart }]) => {
      try {
        const r = await docxToHtml(data, file.name);
        setWord((x) => (x?.f === file ? { ...x, lost: r.lost, html: packStart(r.html, r.start), title: r.title, locked: undefined } : x));
      } catch (e) { setWord((x) => (x?.f === file ? { ...x, lost: [], ...(e instanceof NeedsPassword ? { locked: 'ask' as const } : { failed: true, locked: undefined }) } : x)); }
    }).catch(() => setWord((x) => (x?.f === file ? { ...x, lost: [], failed: true, locked: undefined } : x)));
  };
  // The password is used here, on this device, and forgotten.
  const unlock = async (file: File, password: string) => {
    setWord((x) => (x?.f === file ? { ...x, locked: 'busy' } : x));
    const { openWord, WrongPassword } = await import('./office');
    try { read(file, await openWord(new Uint8Array(await file.arrayBuffer()), password)); }
    catch (e) { setWord((x) => (x?.f === file ? { ...x, ...(e instanceof WrongPassword ? { locked: 'wrong' as const } : { failed: true, locked: undefined }) } : x)); }
  };
  useEffect(() => {
    if (!asked) return setWord(null);
    setWord({ f: asked.f, lost: null });
    read(asked.f, asked.f);
  }, [asked]);
  const toCollab = async () => {
    if (!me || !asked || !word?.html) return;
    const { html, title } = word, { f, to } = asked, last = files.length === 1;
    next();
    busy('Making the Collab document…');
    let id = '';
    try {
      id = await newSharedDoc(me, 'doc', title, to);
      await saveStart(id, html);
      if (last) onMade(id);
    } catch {
      if (id) void removeSharedDoc(id).catch(() => {});
      void tell(`We couldn’t make “${f.name}” into a Collab document. Check your connection, then add it again.`);
    } finally {
      busy('');
    }
  };
  if (!word || !asked) return null;
  const more = files.length - 1;
  return (
    <Window title={<>Turn “{word.f.name}” into a Collab document?</>} label="A Word file" size="md" className="ma-word" onClose={next}
      actions={<>
        <button type="button" className="btn" onClick={next}>{more ? 'Don’t add it' : 'Cancel'}</button>
        {onKeep && <button type="button" className="btn" onClick={() => { next(); onKeep(asked); }}>Keep it as a Word file</button>}
        {make && <button type="button" className="btn primary" disabled={!word.html} onClick={() => void toCollab()}>Make a Collab document</button>}
      </>}
    >
      {more > 0 && <p className="hint">{more === 1 ? 'There’s one more Word file after this one.' : `There are ${more} more Word files after this one.`}</p>}
      <p>You can write in a Collab document with colleagues and learners, right here.{onKeep && ' If you keep the Word file, you can download it and open it in Word.'}</p>
      {word.lost === null ? (
        <p className="hint">Reading the file…</p>
      ) : word.locked ? (
        <WordPassword busy={word.locked === 'busy'} wrong={word.locked === 'wrong'} onOpen={(p) => void unlock(word.f, p)} />
      ) : word.failed ? (
        <p className="ma-word-warn">{onKeep ? 'We couldn’t read this Word file, so you can only keep it as it is.' : 'We couldn’t read this Word file. Check that it opens in Word and was saved as .docx. You can also keep it as it is in My Files.'}</p>
      ) : (
        <div className="ma-word-warn">
          <strong>Some things may be missing.</strong> The new document has the text and formatting, lists, tables, pictures, links, headers and footers, notes, comments and tracked changes. Check the document against the Word file.
          {word.lost.length > 0 && <><span className="ma-word-l">These parts of the file won’t be in the document:</span><ul>{word.lost.map((l) => <li key={l}>{l}</li>)}</ul></>}
        </div>
      )}
    </Window>
  );
}
