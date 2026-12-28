import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { placeOf } from './links';
import { App, Bars, Messaging, Paper } from './plugins';
import { startSaving } from './save';
import { startWindows } from './windows';

let started = false;
/** Stands in the app from its start: links and notifications that open the app, new windows, downloads and the clock's colour. */
export function AppHost() {
  const go = useRef(useNavigate());
  go.current = useNavigate();
  useEffect(() => {
    if (started) return;
    started = true;
    const open = (address: unknown) => { const place = typeof address === 'string' ? placeOf(address) : ''; if (place) go.current(place); };
    startWindows((place) => go.current(place));
    startSaving();
    // A link that started the app comes this way too: the phone keeps it until we listen.
    void App.addListener('appUrlOpen', (e) => open(e.url));
    void Messaging.addListener('notificationActionPerformed', (e) => open((e.notification?.data as { link?: string } | undefined)?.link));
    const root = document.documentElement, clock = () => {
      const dark = root.dataset.theme === 'dark';
      void Bars.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
      void Paper.clock({ colour: dark ? '#1f1d1b' : '#f8f8f9' }).catch(() => {});
    };
    clock();
    new MutationObserver(clock).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }, []);
  return null;
}
