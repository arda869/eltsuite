export type Run = { s?: string; c?: string; p?: string; e?: string; a?: string; b?: boolean; i?: boolean; l?: string; u?: string };
export type Rule = { k: string; op: string; v?: string };
export type When = { any?: boolean; rules: Rule[] };
export type BlockType = 'heading' | 'subheading' | 'label' | 'text' | 'small' | 'button' | 'picture' | 'panel' | 'list' | 'code' | 'line' | 'footer' | 'part';
export type Block = { id: string; type: BlockType; when?: When; runs?: Run[]; items?: { runs: Run[] }[]; l?: string; u?: string; src?: string; alt?: string; k?: string };
export type Template = { subject: Run[]; preview: Run[]; blocks: Block[] };
export type Example = { name: string; values: Record<string, string>; links?: Record<string, string>; parts?: Record<string, { html: string; text: string }>; facts?: Record<string, boolean> };
export type Named = { k: string; label: string; about?: string };
/** Something true or not about an email, both ways in words: “they’ll be an admin”, “they won’t be an admin”. */
export type Fact = { k: string; yes: string; no: string };
export type EmailDef = { key: string; group: string; name: string; about: string; ends?: string; chips: Named[]; links?: Named[]; parts?: Named[]; facts?: Fact[]; must: { l?: string; k?: string; c?: string; s?: string }[]; /** One the owner made (own-def.js). */ own?: boolean; original: Template; examples: Example[] };
export const MOST_BLOCKS: number;
export class TemplateError extends Error {}
export function safeLink(v: unknown): string;
export function renderEmail(t: Template, ctx: Partial<Example>, o?: { mark?: boolean }): { subject: string; html: string; text: string };
export function cleanTemplate(def: EmailDef, t: unknown, o?: { draft?: boolean }): Template;
export function cantPublish(def: EmailDef, template: Template): string;
