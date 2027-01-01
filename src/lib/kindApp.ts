// Which app makes each kind of file. While that app is off for a teacher, no menu offers to make one (components/AppGate
// closes the app's own page). Files already made still open.
const APP_OF_KIND: Record<string, string> = { doc: 'collab', pdf: 'pdf', lesson: 'lessons', minigame: 'minigames', survey: 'surveys' };
/** The app whose switch decides, for a kind of file. Flashcards, writing tasks and the rest go by My Files. */
export const appOfKind = (kind: string) => APP_OF_KIND[kind] ?? 'files';
