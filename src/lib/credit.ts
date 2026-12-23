// Whose work this is, on everything printed and on the pages its QR codes open.
export type Credit = { name: string; org?: string };
// fromHub: 'all' or 'some' of the tasks came from our own Resource Hub, so it isn't all the teacher's work.
export function creditWords({ name, org }: Credit, fromHub?: 'all' | 'some'): { by: string; note: string } {
  const by = `${name ? `Prepared by ${name}` : 'Prepared'}${org ? ` · ${org}` : ''} · Made with ELT Suite`;
  const note = fromHub === 'all' ? `This material comes from the ELT Suite Resource Hub. ${name || 'The teacher'} may have changed it.`
    : fromHub ? `Some of this material comes from the ELT Suite Resource Hub. The rest is the work of ${name || 'its author'}, and ELT Suite doesn’t review or endorse it.`
    : `The content of this material is the work of ${name || 'its author'}. ELT Suite provides the tools used to make it, and doesn’t review or endorse its content.`;
  return { by, note };
}
