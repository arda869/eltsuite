import type { EmailDef } from '../../functions/emails/render.js';

/** What a chip is called: a fact about the person, or a link. */
export const chipName = (def: EmailDef, r: { c?: string; a?: string }) => (r.a ? def.links?.find((x) => x.k === r.a) : def.chips.find((x) => x.k === r.c))?.label ?? 'Chip';
