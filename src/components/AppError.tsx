import { fetchingAhead } from '../lib/fetchAhead';
import { Component, type ReactNode } from 'react';
import { tellFault } from '../lib/faults';
import { KEPT, workIsKept } from '../lib/offlineWords';
import { ProblemButton } from './ProblemWindow';
import { Wordmark } from './Mark';

// When a part of the app fails to load (often: a new version was published while the tab was
// open), the page reloads itself once; anything else shows a short note with a reload button,
// never a blank page or an endless loading screen.
const KEY = 'll.reloadedAt';
export const isChunkError = (e: unknown) => /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch dynamically|ChunkLoadError|Unable to preload/i.test(String((e as Error)?.message ?? e));
/** The parts of the app this page needs weren't there and can't be fetched: a reload would only lose the app. */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
export function reloadOnce() {
  if (isOffline()) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* fine */
  }
  window.location.reload();
  return true;
}
export function watchChunkErrors() {
  window.addEventListener('vite:preloadError', (e) => {
    if (fetchingAhead()) return; // nobody has asked for it yet: opening it says what is wrong
    // Without a reload the error goes on to AppError, which says what happened.
    if (reloadOnce()) e.preventDefault();
  });
  window.addEventListener('unhandledrejection', (e) => isChunkError(e.reason) && reloadOnce());
}

/** Round what stands over a page (Search, the chat windows): when it can't be loaded, the page itself stays as it is. */
export class OverPage extends Component<{ children: ReactNode; onFail?: () => void }, { off: boolean }> {
  state = { off: false };
  static getDerivedStateFromError() { return { off: true }; }
  componentDidCatch(err: unknown) {
    console.error(err);
    if (isChunkError(err) && reloadOnce()) return;
    tellFault('part', err);
    this.props.onFail?.();
  }
  render() { return this.state.off ? null : this.props.children; }
}

export class AppError extends Component<{ children: ReactNode }, { err: unknown }> {
  state = { err: null as unknown };
  static getDerivedStateFromError(err: unknown) {
    return { err };
  }
  componentDidCatch(err: unknown) {
    console.error(err);
    if (isChunkError(err) && reloadOnce()) return;
    tellFault('screen', err);
  }
  // Back online, the page they asked for opens by itself. Going back shows the page they came from, which is still here.
  online = () => { if (isChunkError(this.state.err)) window.location.reload(); };
  componentDidMount() { window.addEventListener('online', this.online); }
  componentWillUnmount() { window.removeEventListener('online', this.online); }
  render() {
    if (!this.state.err) return this.props.children;
    if (isChunkError(this.state.err) && isOffline())
      return (
        <main className="app-err">
          <Wordmark />
          <h1 role="alert">You’re offline, so we couldn’t open this page</h1>
          <p>Check your connection. The page will open by itself when you’re back online.{workIsKept() && ' ' + KEPT}</p>
          {window.history.length > 1 && <span className="app-err-acts"><button type="button" className="btn primary" onClick={() => window.history.back()}>Go back</button></span>}
        </main>
      );
    return (
      <main className="app-err">
        <Wordmark />
        <h1 role="alert">We couldn’t open this page</h1>
        <p>{isChunkError(this.state.err) ? 'There’s a new version of ELT Suite. Reload the page to open it.' : 'Reload the page. If the problem continues, go back to the start page.'}</p>
        <span className="app-err-acts">
          <button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload</button>
          <a className="btn" href="/">Go to the start page</a>
          <ProblemButton />
        </span>
      </main>
    );
  }
}
