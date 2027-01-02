import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { Avatar } from '../../components/avatars';
import { Window } from '../../components/Window';
import { closeUnlessTyped } from '../../lib/ask';
import { postAnnouncement } from '../../lib/announce';
import { openChat, openClassChat, sendMsg, type Chat, type Person } from '../../lib/chat';
import { messageRules, useOrgShown } from '../../lib/classRules';
import type { ClassDoc } from '../../lib/classes';
import { newsText, type ClassNews } from '../../lib/classNews';
import { db } from '../../lib/firebase';
import '../../components/announce-window.css';

type Way = { chat?: Chat; /** A class of one: the learner, in the chat with the teacher. */ one?: Person; learners: number };
const count = (n: number) => `${n} ${n === 1 ? 'learner' : 'learners'}`;

/** Tell the class what changed in the calendar. The message is written already; the teacher reads it, and sends it. It goes
 *  to the class chat, or as an announcement where learners can't use one. */
export function TellClass({ c, learners, me, news, again, onSent, onClose }: { c: ClassDoc; learners: number; me: { uid: string; name: string }; news: ClassNews; again: boolean; onSent: () => void; onClose: () => void }) {
  const [first, setFirst] = useState(() => (learners === 1 ? '' : newsText(news, again))), [text, setText] = useState(first);
  const [way, setWay] = useState<Way | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const org = useOrgShown(c.org), ready = !c.org || !!org, rules = messageRules(c, org), chats = rules.chat;
  const mine = { key: me.uid, name: me.name || 'Teacher', role: 'teacher' as const };
  useEffect(() => {
    if (!ready) return;
    let here = true;
    const find = async (): Promise<Way> => {
      const only = learners === 1 ? await getDocs(collection(db, 'classes', c.id, 'learners')) : null, l = only?.size === 1 ? only.docs[0] : undefined;
      const one: Person | undefined = l && { key: l.id, name: String(l.get('displayName') ?? ''), role: 'learner', classId: c.id };
      if (here && learners === 1) { const words = newsText(news, again, one?.name.split(' ')[0] || undefined); setFirst(words); setText(words); }
      if (rules.on && one?.name) return { one, learners };
      const id = chats ? await openClassChat(mine, c.id) : undefined, d = id ? await getDoc(doc(db, 'chats', id)) : null, chat = d?.exists() ? ({ ...d.data(), id } as Chat) : null;
      const inIt = chat ? chat.members.filter((k) => chat.roles?.[k] === 'learner').length : 0;
      return chat && inIt && !chat.shut && !(chat as { off?: boolean }).off ? { chat, learners: inIt } : { learners };
    };
    find().catch((e): Way => (console.warn('class chat', e), setText((t) => t || newsText(news, again)), { learners })).then((w) => here && setWay(w));
    return () => { here = false; };
  }, [ready, chats, c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => void closeUnlessTyped(text !== first, onClose);
  const send = async () => {
    const say = text.trim();
    if (busy || !way || !say) return;
    setBusy(true); setError('');
    try {
      let chat = way.chat;
      if (way.one) { const id = await openChat(mine, [way.one]); chat = { ...((await getDoc(doc(db, 'chats', id))).data() as Chat), id }; }
      if (chat) await sendMsg(chat, mine, { text: say, content: { type: 'doc', content: say.split('\n').map((l) => ({ type: 'paragraph', ...(l ? { content: [{ type: 'text', text: l }] } : {}) })) }, blocks: 0, mentions: [] });
      else await postAnnouncement(c.id, { text: say, to: 'all', chime: true, byName: mine.name.split(' ')[0] });
      onSent();
    } catch (e) {
      console.error(e);
      setError('We couldn’t send the message. Check your connection and try again. Your message is still here.'); setBusy(false);
    }
  };
  return (
    <Window title="Tell the class" label="Tell the class" size="sm" className="tell-class" onClose={close}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !way || !text.trim()} onClick={() => void send()}>{busy ? 'Sending…' : 'Send'}</button>
      </>}>
      <label className="an-card">
        <Avatar k={me.uid} name={mine.name} size={36} />
        <span>
          <b>{mine.name}</b>
          <textarea aria-label="Message" value={text} maxLength={2000} autoFocus onChange={(e) => setText(e.target.value)} />
        </span>
      </label>
      <p className="hint" role="status">
        {!way ? 'One moment…' : way.one ? `Goes to your chat with ${way.one.name}.` : way.chat ? `Goes to the class chat of ${c.name}, to ${count(way.learners)}.` : `${c.name} can’t use its class chat now, so this goes as an announcement. ${count(way.learners).replace(/^./, (x) => x.toUpperCase())} will see it on Home and in lessons.`}
      </p>
    </Window>
  );
}
