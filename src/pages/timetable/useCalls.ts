import { useEffect, useState } from 'react';
import { copyText } from '../../lib/copyText';
import { useAuth } from '../../lib/auth';
import { chatError, chatTitle, openChat, useChats, type Chat, type Person } from '../../lib/chat';
import { callLinkUrl, callOn, callStartError, makeCallLink, openCall, startChatCall, takeRoom, type CallKind } from '../../lib/calls';
import { useDirectory } from '../../lib/directory';
import { tell } from '../../lib/ask';

// Calling from the timetable: a colleague, a learner or a group, and a call anyone can join with
// its link. The side panel, the “Call a person” card and the call history share this.
export type Calls = ReturnType<typeof useCalls>;

export function useCalls() {
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const chats = useChats(uid);
  const dir = useDirectory();
  const me: Person = dir?.me ?? { key: uid, name: user?.displayName || 'Teacher', role: 'teacher' };
  const [calling, setCalling] = useState('');
  const [link, setLink] = useState('');
  const [making, setMaking] = useState(false);
  const [copied, setCopied] = useState(false);

  // A call in a chat, or with one person: their chat is made the first time.
  const call = async (key: string, kind: CallKind, c?: Chat, p?: Person) => {
    if (calling) return;
    setCalling(key);
    try {
      let chat = c;
      if (!chat && p) {
        const id = await openChat(me, [p]);
        chat = (chats ?? []).find((x) => x.id === id) ?? { id, kind: 'dm', members: [me.key, p.key], names: { [me.key]: me.name, [p.key]: p.name }, roles: { [me.key]: me.role, [p.key]: p.role }, classId: p.classId ?? null, createdBy: me.key, at: Date.now(), lastAt: Date.now() };
      }
      if (!chat) return;
      const k = await startChatCall(chat, me, kind);
      openCall({ url: k.url, title: chatTitle(chat, me.key), kind: k.kind, chatId: chat.id, code: k.code });
      if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => {});
      return true;
    } catch (e) {
      void tell(chatError(e, callStartError(e, 'We couldn’t start the call. Try again.')));
    } finally {
      setCalling('');
    }
  };
  const join = (c: Chat) => {
    const k = callOn(c);
    if (k) openCall({ url: k.url, title: chatTitle(c, uid), kind: k.kind, chatId: c.id, code: k.code });
  };
  // A call of your own, now. The link people get is ours: eltsuite.com/call/<code>.
  const makeLink = async () => {
    if (making) return;
    setMaking(true);
    try {
      const r = await takeRoom('instant:' + uid);
      const name = user?.displayName || 'Teacher';
      const title = `${name.split(' ')[0]}’s call`;
      const code = await makeCallLink({ url: r.url, title, kind: 'video', byName: name });
      setLink(callLinkUrl(code));
      openCall({ url: r.url, title, kind: 'video', sub: 'Anyone with the link can join', code });
      return true;
    } catch (e) {
      void tell(callStartError(e, 'We couldn’t start the call. Try again.'));
    } finally {
      setMaking(false);
    }
  };
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = () => (void copyText(link), setCopied(true));
  return { uid, me, chats, dir, calling, call, join, link, setLink, making, makeLink, copied, copy };
}
