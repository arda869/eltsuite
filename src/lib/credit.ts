// Whose work this is, on everything printed and on the pages its QR codes open.
export type Credit = { name: string; org?: string };
export function creditWords({ name, org }: Credit): { by: string; note: string } {
  const by = `${name ? `Prepared by ${name}` : 'Prepared'}${org ? ` · ${org}` : ''} · Made with ELT Suite`;
  const note = `The content of this material is the work of ${name || 'its author'}. ELT Suite provides the tools used to make it, and doesn’t review or endorse its content.`;
  return { by, note };
}
