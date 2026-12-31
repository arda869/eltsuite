// The page's own write when a message is deleted or changed where a teacher and a learner are in the chat: the copy of what it
// said goes with the change (changeMessage in src/lib/chat.ts). Used by the tests that run against the real rules.
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';

/** `also(batch)` adds what goes in the same write, and `copy` changes the copy, to see it refused. */
export async function changeKept(ref, patch, also = () => {}, copy = (c) => c) {
  const was = (await getDoc(ref)).data(), kept = (was.kept ?? 0) + 1, b = writeBatch(ref.firestore), [, chat] = ref.path.split('/');
  b.set(doc(ref.firestore, `chats/${chat}/keptMsgs/${ref.id}_${kept}`), copy({ ...was, copy: { msg: ref.id, at: serverTimestamp(), gone: patch.deleted === true } }));
  b.update(ref, { ...patch, kept });
  also(b);
  return b.commit();
}
