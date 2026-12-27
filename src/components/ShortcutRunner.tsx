import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { lockKeysToo, typingIn } from '../lib/keys';
import { lessonNeedsRoom } from '../lib/lessonRoom';
import { COMMANDS, canRunHere, comboOf, isWorkPage, keysNow, loadKeys, lockCodesNow, type Cmd } from '../lib/shortcuts';
import { newSharedDoc } from '../lib/sharedDocs';

// Runs the shortcuts teachers can change (lib/shortcuts.ts): G then H goes Home, N then D makes a
// document, and so on. Sequences wait a moment for the second key. Never while typing, and never inside a
// lesson, a document or a file.
export function ShortcutRunner() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const teacher = profile?.role === 'teacher';
  useEffect(() => { if (user && teacher) void loadKeys(user.uid); }, [user?.uid, teacher]); // eslint-disable-line react-hooks/exhaustive-deps
  // In full screen the browser hands over its own keys a teacher has used (Ctrl+T and so on).
  useEffect(() => { if (teacher) lockKeysToo(lockCodesNow); }, [teacher]);
  useEffect(() => {
    if (!teacher) return;
    let first = '';
    let timer = 0;
    const run = async (c: Cmd) => {
      if (c.id === 'copy-suite-script') { window.dispatchEvent(new Event('ll:copy-as-text')); return; }
      if (c.make && user) {
        if (c.make === 'lesson' && lessonNeedsRoom()) return;
        const id = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, c.make);
        return navigate('/doc/' + id);
      }
      if (c.to) navigate(c.to);
    };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const combo = comboOf(e);
      if (!combo) return;
      const keys = keysNow();
      const bound = COMMANDS.filter((c) => c.id !== 'search').map((c) => ({ c, k: keys[c.id] || c.def }));
      const plain = !combo.includes('Mod') && !combo.includes('Ctrl') && !combo.includes('Alt');
      // Plain keys and sequences never while typing, in a window on top, where something is being edited or taught
      // (isWorkPage), or in a part with keys of its own (data-own-keys: the Recording and Video editors, where G,
      // F and S are tools, and the class notebook).
      if (plain && (typingIn(e.target) || isWorkPage(window.location.pathname) || document.querySelector('.wn-back:not(.wn-hidden), [role="dialog"][aria-modal="true"], [data-own-keys]'))) { first = ''; return; }
      const seq = first ? first + ' ' + combo : combo;
      const hit = bound.find((b) => b.k === seq);
      if (hit && canRunHere(hit.k, !!document.fullscreenElement)) {
        if (hit.c.id === 'copy-suite-script' && !(document.activeElement as HTMLElement | null)?.closest('.ProseMirror')) return;
        e.preventDefault();
        first = '';
        window.clearTimeout(timer);
        void run(hit.c);
        return;
      }
      if (!first && bound.some((b) => b.k.split(' ').length > 1 && b.k.split(' ')[0] === combo)) {
        first = combo;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { first = ''; }, 1500);
        return;
      }
      first = '';
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); window.clearTimeout(timer); };
  }, [teacher, user, navigate]);
  return null;
}
