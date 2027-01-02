import { makeThing, makingFile } from '../lib/useMaking';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppOn } from '../lib/admin';
import { useAuth } from '../lib/auth';
import { leftKey } from '../lib/keys';
import { oldKey, toldOnce } from '../lib/oldKeys';
import { COMMANDS, choicesNow, comboOf, covered, isWorkPage, keysForLearner, label, loadKeys, midWord, newHere, placeNow, pressed, withLetters, type Cmd, type NewHere } from '../lib/shortcuts';
import { SHORTCUTS } from '../lib/shortcutTable';
import { newSharedDoc } from '../lib/sharedDocs';
import { AppLogo } from './AppGrid';
import { openLetters, pagePrint } from './ContextMenu';
import { canToast, showToast } from './Window';

const LOGO: Record<string, string> = { '/': 'home', '/classes': 'classes', '/my-files': 'files', '/people': 'people', '/timetable': 'timetable', '/resource-hub': 'resourcehub', '/collab': 'collab', '/media': 'media' };
const ICON: Partial<Record<Cmd['id'], string>> = { 'go-settings': 'settings', 'new-doc': 'page', 'new-lesson': 'lessonDevices', 'new-recording': 'mic', 'new-video': 'video' };

// The shortcuts that work on every page: G and N with their lists, Save, Print, and the keys teachers chose themselves.
export function ShortcutRunner() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const teacher = profile?.role === 'teacher';
  useEffect(() => { keysForLearner(profile?.role !== 'teacher'); }, [profile?.role]);
  useEffect(() => {
    if (!user || !teacher) return;
    let timer = 0;
    // A key they chose that the browser uses has stopped. Said once, so it waits for the page to be there and looked at.
    const say = () => {
      if (!choicesNow().stopped.length) return;
      if (!canToast() || !document.querySelector('.topbar') || document.visibilityState !== 'visible' || covered()) return void (timer = window.setTimeout(say, 1000));
      const { stopped } = choicesNow(), told = stopped.filter((x) => !toldOnce(`own ${x.id} ${x.key}`));
      if (!told.length) return;
      const c = COMMANDS.find((x) => x.id === told[0].id)!, now = choicesNow();
      showToast(told.length > 1 ? 'Some shortcuts you chose are your browser’s keys, so they’ve stopped. Choose others in Settings.'
        : `${label(told[0].key)} is your browser’s key, so your shortcut for ${c.label} has stopped. ${now.combo[c.id] ? `Press ${label(now.combo[c.id]!)}, or choose` : now.letter[c.id] ? `Press ${c.group === 'New' ? 'N' : 'G'}, then ${now.letter[c.id]}, or choose` : 'Choose'} another in Settings.`);
    };
    let gone = false;
    void loadKeys(user.uid).then(() => { if (!gone) timer = window.setTimeout(say, 1000); });
    return () => { gone = true; window.clearTimeout(timer); };
  }, [user?.uid, teacher]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = useAppOn(), go = useRef({ user, navigate, on });
  go.current = { user, navigate, on };
  useEffect(() => {
    const run = async (c: Cmd) => {
      const { user, navigate, on } = go.current;
      // The app's own page says that it is off, and whom to ask.
      if (c.app && !on(c.app)) return navigate(c.make === 'lesson' ? '/lessons' : c.app === 'media' ? '/media' : c.to ?? `/${c.app}`);
      if (c.id === 'copy-suite-script') return void window.dispatchEvent(new Event('ll:copy-as-text'));
      if (c.make && user) {
        const kind = c.make;
        void makeThing(makingFile(kind), async () => `/doc/${await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, kind, '', '', { toOpen: true })}`, navigate);
      } else if (c.to) navigate(c.to);
    };
    // `only`: inside a file, its own things alone.
    const list = (group: 'Go to' | 'New', here: NewHere[] = [], only = false) => {
      const { letter } = choicesNow(), rows = only ? [] : COMMANDS.filter((c) => c.group === group && (!c.app || go.current.on(c.app)));
      openLetters(group === 'New' ? 'New…' : 'Go to…', [
        ...withLetters(here, only).map((h) => ({ label: h.label, icon: h.icon, drawn: h.icon === 'classes' ? <AppLogo k="classes" size={24} /> : undefined, letter: h.letter, onClick: h.run })),
        ...rows.map((c) => ({ label: c.label, icon: ICON[c.id], drawn: c.to && LOGO[c.to] ? <AppLogo k={LOGO[c.to]} size={24} /> : undefined, letter: letter[c.id], onClick: () => void run(c) })),
      ]);
    };
    const key = (e: KeyboardEvent) => {
      const at = placeNow(), inFile = isWorkPage(window.location.pathname) || !!document.querySelector('[data-own-keys]');
      // A file saves as you go. The browser's own Save would keep a broken copy of the page, so its window never opens here.
      if (pressed(e, 'save') && (inFile || at.some((x) => SHORTCUTS.save.places.includes(x)))) {
        const done = e.defaultPrevented;
        e.preventDefault();
        if (!done && !e.repeat && !covered() && !at.includes('media') && window.dispatchEvent(new Event('elt:save-now', { cancelable: true }))) showToast('Your work saves by itself as you go.');
        return;
      }
      if (e.defaultPrevented) return;
      const print = pressed(e, 'print') && at.some((x) => SHORTCUTS.print.places.includes(x)) && !covered() ? pagePrint() : null;
      if (print) { e.preventDefault(); if (!e.repeat) print(); return; }
      if (e.repeat) return;
      if (teacher) {
        const here = newHere();
        if (midWord()) return say(e);
        if (pressed(e, 'go') && !inFile) { e.preventDefault(); return list('Go to'); }
        if (pressed(e, 'make') && (!inFile || here?.when?.(e))) { e.preventDefault(); return list('New', here?.items(), inFile); }
        const combo = comboOf(e), mine = choicesNow().combo, own = combo ? COMMANDS.find((c) => c.id !== 'search' && mine[c.id] === combo) : undefined;
        if (own && !covered() && (own.id !== 'copy-suite-script' || document.activeElement?.closest('.ProseMirror'))) { e.preventDefault(); return void run(own); }
      }
      say(e);
    };
    const say = (e: KeyboardEvent) => { const told = teacher ? oldKey(e) : ''; if (told) showToast(told); };
    window.addEventListener('keydown', key);
    leftKey(say);
    return () => { window.removeEventListener('keydown', key); leftKey(null); };
  }, [teacher]);
  return null;
}
