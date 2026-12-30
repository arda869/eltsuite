// Who the learner talks to. The app draws them (src/speaking/talk/people.tsx); the service gives them their voice.
// A conversation with nobody chosen has the voice it always had, and one of the women, always the same one.
export const PARTNERS = [
  { id: 'curls', voice: 'marin', name: 'A woman with curly hair' },
  { id: 'bob', voice: 'marin', name: 'A woman with a short bob' },
  { id: 'glasses', voice: 'marin', name: 'An older woman with glasses' },
  { id: 'beard', voice: 'cedar', name: 'A man with a beard' },
  { id: 'moustache', voice: 'cedar', name: 'An older man with a moustache' },
  { id: 'freckles', voice: 'cedar', name: 'A young man with red hair' },
];
const FIRST = PARTNERS.filter((p) => p.voice === 'marin');
/** The partner a teacher chose; '' when nobody was. */
export const cleanPartner = (id) => (PARTNERS.some((p) => p.id === id) ? id : '');
/** Who is there: the one chosen, or one that stays the same for this conversation. */
export function partnerOf(config) {
  const id = cleanPartner(config?.partner); if (id) return id;
  let n = 0; for (const c of String(config?.id ?? '')) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return FIRST[n % FIRST.length].id;
}
export const voiceOf = (config) => PARTNERS.find((p) => p.id === cleanPartner(config?.partner))?.voice ?? 'marin';
