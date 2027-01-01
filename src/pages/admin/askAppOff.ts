import { ask } from '../../lib/ask';

// What these apps make, in each app's own word. What is made already still opens from a class, My Files or a saved link while the app is off.
const MAKES: Record<string, string> = { lessons: 'lessons', collab: 'documents', pdf: 'PDFs', media: 'recordings and videos', minigames: 'minigames', surveys: 'surveys', files: 'files' };
/** What stops and what goes on while an app is off. */
export function appOffWords({ k, name }: { k: string; name: string }) {
  const what = MAKES[k], again = `until you turn ${name} on again`, rest = 'Nothing is deleted, and nothing changes for learners.';
  if (!what) return `Teachers can’t open ${name} ${again}. ${rest}`;
  const same = what.toLowerCase() === name.toLowerCase();
  return `Teachers can’t open ${name} or make new ${same ? 'ones' : what} ${again}. ${what[0].toUpperCase() + what.slice(1)} they’ve already made still open, in classes and from saved links. ${rest}`;
}
// Before an app is turned off for many teachers at once (Super Admin's Apps, an organisation's Rules).
export const askAppOff = (app: { k: string; name: string }, who: string) => ask(`Turn ${app.name} off for ${who}? ${appOffWords(app)}`, { ok: `Turn ${app.name} off` });
