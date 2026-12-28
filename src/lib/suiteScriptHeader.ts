// Whether a text is in the older form, apart from what reads it: every paste asks, and hardly any is.
export const SUITE_SCRIPT_HEADER = 'SuiteScript v1';

// Teachers copy whole answers from AI chats: a sentence before the code, the code in one or more
// code blocks (sometimes with a "suitescript" or "Copy code" line), a sentence after. This finds
// the script in all of that. Code blocks that start with the header are joined in order, with one
// header; otherwise everything before the header line is dropped. Text without a header is
// returned unchanged, so ordinary paste is never touched.
export function unfenceSuiteScript(text: string): string {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const isHeader = (line: string) => line.trim() === SUITE_SCRIPT_HEADER;
  const join = (parts: string[]) => {
    const bodies = parts.map(part => {
      const lines = part.split('\n');
      const first = lines.findIndex(line => line.trim());
      return lines.slice(first + 1).filter(line => !isHeader(line)).join('\n').replace(/\s+$/, '');
    });
    return [SUITE_SCRIPT_HEADER, ...bodies.filter(body => body.trim())].join('\n');
  };
  const blocks = [...source.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/gm)].map(match => match[2]);
  const scripts = blocks.filter(block => isHeader(block.split('\n').find(line => line.trim()) ?? ''));
  if (scripts.length) return join(scripts);
  const lines = source.split('\n');
  const at = lines.findIndex(isHeader);
  if (at < 0) return text;
  if (at === 0 && !lines.slice(1).some(isHeader)) return text;
  return join([lines.slice(at).join('\n')]);
}

export function isSuiteScript(text: string): boolean {
  text = unfenceSuiteScript(text);
  return text.replace(/^\uFEFF/, '').replace(/^SuiteScript v1\r\n?/, `${SUITE_SCRIPT_HEADER}\n`).startsWith(`${SUITE_SCRIPT_HEADER}\n`);
}
