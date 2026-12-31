// When learners see a recording's script in one task. Nothing to load: the stand-in for the server in the tests uses it too.
const priority = { none: 0, after: 1, button: 2, karaoke: 2 };

// A recording can occur more than once in a task. The strictest placement wins so
// one permissive copy cannot expose a Hidden or After listening copy in that task.
export function savedMediaMode(content, mediaId) {
  const modes = [];
  const visit = node => {
    if (['media', 'inlineMedia'].includes(node?.type) && node.attrs?.media === mediaId) {
      const mode = node.attrs?.scriptMode || (node.type === 'inlineMedia' ? 'none' : 'karaoke');
      modes.push(Object.hasOwn(priority, mode) ? mode : 'none');
    }
    if (Array.isArray(node?.content)) node.content.forEach(visit);
  };
  visit(content);
  return modes.sort((a, b) => priority[a] - priority[b])[0] || null;
}
