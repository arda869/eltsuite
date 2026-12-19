import { registerElement } from './elementKinds';
import { PICK_MODES } from './RandomPick';
import { ACTIVITY_LABELS, type ActivityKind } from '../communicative/model';

// Elements whose own files belong to other work in progress: they get the shared bar from here, so
// their insides stay as they are.

registerElement('randomPick', {
  name: 'Random pick',
  within: true,
  choices: ({ node, update }) => [
    { type: 'seg', label: 'Show as', value: String(node.attrs.mode ?? 'cards'), options: PICK_MODES.map((m) => ({ value: m.key, label: m.label })), set: (v) => update({ mode: v }) },
  ],
});

registerElement('communicativeActivity', {
  name: (n) => ACTIVITY_LABELS[n.attrs.kind as ActivityKind] ?? 'Communicative activity',
  within: true,
});
