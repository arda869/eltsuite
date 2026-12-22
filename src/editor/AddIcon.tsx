import { Glyph } from '../components/CommandIcons';
import { UiIcon } from '../components/UiIcon';
import { cardOfKey, groupOf } from './addCatalogue';

// The small icon of something you can add: the menus' own icon where it has one (a table, a heading, a
// video), and the icon of its group in the Add window for the rest.
const OWN: Record<string, string> = {
  heading: 'heading', h1: 'heading', h2: 'heading', h3: 'heading', text: 'normalText', divider: 'line', cite: 'cite', list: 'bulletList', numbered: 'numberedList', checklist: 'checklist', table: 'table', image: 'picture', picture: 'picture',
  pagebreak: 'pageBreak', column: 'columnBreak', linkcard: 'link', textbox: 'box', info: 'info', ipa: 'ipa', stress: 'stress', definition: 'definition',
  media: 'sound', 'inline-video': 'video', video: 'video', pdf: 'pdf', emoji: 'emoji', icon: 'emoji', symbols: 'labels', timer: 'timer', reveal: 'eye', __more: 'elements',
};
export function AddIcon({ of, size = 16 }: { of: string; size?: number }) {
  if (OWN[of]) return <Glyph icon={OWN[of]} size={size} />;
  const card = cardOfKey(of);
  // A tick in a menu means “on”: questions have the Questions button's icon.
  if (card?.group === 'questions') return <Glyph icon="questions" size={size} />;
  return card ? <UiIcon name={groupOf(card.group)?.icon ?? 'plus'} size={size} /> : <Glyph icon="elements" size={size} />;
}
