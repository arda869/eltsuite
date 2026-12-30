// Are we in one of the iPhone and iPad apps, and which? With no imports, so that small shared files (site.ts) can ask
// without bringing the app's parts with them (native.ts).

type Bridge = { isNativePlatform?: () => boolean };

/** Are we inside the app? The app puts `Capacitor` on the window before any of our code runs. */
export const inApp = () => {
  try { return (globalThis as { Capacitor?: Bridge }).Capacitor?.isNativePlatform?.() === true; } catch { return false; }
};

/** Two apps, one site: ELT Suite for teachers and ELT Suite Learner. The app says which it is before any of our code runs
    (SuiteViewController.swift). '' on the website. */
export const whichApp = (): '' | 'teacher' | 'learner' => (!inApp() ? '' : (globalThis as { ELT_APP?: string }).ELT_APP === 'learner' ? 'learner' : 'teacher');

/** Is this address on the site that is open? Compared by its parts: the app's own address may have no origin to compare. */
export const isHere = (u: { protocol: string; host: string }) => u.protocol === location.protocol && u.host === location.host;
