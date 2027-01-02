import { useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { pieceIds, toBase64 } from '../../lib/archive';
import { acceptFor, allowed, type FileKind } from '../../lib/uploads';
import { isProgram } from '../../lib/programFile';
import { NotHere } from '../../lib/uploadPlan';
import { extOf, sizeText } from '../../lib/fileStore';
import { mediaCol, mediaDoc } from '../../lib/media';
import { sendMsg, type Chat, type Msg, type Person } from '../../lib/chat';
import { tell } from '../../lib/ask';
import { FileIcon } from '../../components/FileIcon';
import './chat-file.css';

// A file a learner sends from their device: kept with the chat in pieces, as voice notes are, and only ever downloaded,
// never opened inside the app. Documents and sound files: a picture has a way of its own, and so has speaking.
export type ChatFile = NonNullable<Msg['att']>;
const PIECE = 450 * 1024;
export const MOST_BYTES = 5 * 1024 * 1024;
const KINDS: FileKind[] = ['documents', 'sound'];
export const FILE_ACCEPT = acceptFor(KINDS);

/** Why this file can't be sent, or ''. */
export const fileStop = (f: File) => !allowed(KINDS, f) ? 'You can only send documents and sound files here, such as PDF, Word, PowerPoint or MP3.' : f.size > MOST_BYTES ? 'This file is too big. You can send files up to 5 MB.' : !f.size ? 'This file is empty. Choose another file.' : '';

export async function sendFile(c: Chat, me: Person, f: File, more: Pick<Msg, 'replyTo'> = {}) {
  if (await isProgram(f)) throw new NotHere('This file is a program. A program can harm someone’s computer, so you can’t send it.');
  const bytes = new Uint8Array(await f.arrayBuffer()), space = 'chat:' + c.id, media = doc(mediaCol(space)), parts = Math.ceil(bytes.length / PIECE), ids = pieceIds(media.id, { parts });
  // The pieces first, a few at a time; the message, last, is what shows them.
  for (let k = 0; k < parts; k += 4) {
    const batch = writeBatch(db);
    ids.slice(k, k + 4).forEach((id, i) => { const piece = bytes.subarray((k + i) * PIECE, (k + i + 1) * PIECE); batch.set(mediaDoc(space, id), { part: k + i, data: toBase64(piece), size: piece.length }); });
    await batch.commit();
  }
  const name = f.name.length > 120 ? f.name.slice(0, 110) + '.' + extOf(f.name) : f.name;
  await sendMsg(c, me, { text: name, content: null, blocks: 0, mentions: [], att: { media: media.id, name, size: f.size, parts }, ...more }, undefined, (batch, mid) => batch.set(media, { kind: 'file', type: 'application/octet-stream', size: f.size, parts, msg: mid, createdAt: serverTimestamp() }));
}

export function ChatFileCard({ att, chatId }: { att: ChatFile; chatId: string }) {
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try {
      const pieces = await Promise.all(pieceIds(att.media, { parts: att.parts }).map((id) => getDoc(mediaDoc('chat:' + chatId, id))));
      if (pieces.some((p) => !p.exists())) throw new Error('A piece is missing.');
      const url = URL.createObjectURL(new Blob(pieces.map((p) => Uint8Array.from(atob(String(p.data()!.data)), (x) => x.charCodeAt(0))), { type: 'application/octet-stream' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: att.name });
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      console.error(e);
      void tell('We couldn’t download this file. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  return (
    <button type="button" className="chat-file" disabled={busy} onClick={() => void get()} aria-label={`Download ${att.name}`}>
      <FileIcon kind="file" sub={extOf(att.name)} size={40} />
      <span><b>{att.name}</b><small>{busy ? 'Downloading…' : `${sizeText(att.size)} · Download`}</small></span>
    </button>
  );
}
