import { useEffect, useMemo, useState } from 'react';
import { PaperPane } from '../lessons/PaperPane';
import { useSheet, type SheetTask } from '../lessons/useSheet';
import type { Zoom } from '../lessons/SheetView';
import { lessonStyleOf } from '../lib/lessonStyle';
import { coverMarkup } from '../components/Covers';
import type { HubCollection } from './catalog';
import type { HubResourceDraft, HubResourceEdition } from './hubEditorData';
import { publishedResourceToActivity } from './usePublishedHubResources';
import { publishedTasks } from './resourceTasks';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// The Resource Hub editor's paper view: the same pane as Classes and lesson files, drawn by the same
// print engine with the collection's look. Only class-only things (class colour, learners' copies) are
// absent. Of a task's versions, the one being edited prints, as Classes prints one version.
export function HubPaperPane({ draft, collection, active, setActive }: { draft: HubResourceDraft; collection?: HubCollection; active: string; setActive: (id: string) => void }) {
  const [zoom, setZoomState] = useState<Zoom>(() => { try { return localStorage.getItem('rhe-paper-fit') === 'page' ? 'page' : 'width'; } catch { return 'width'; } });
  const setZoom = (z: Zoom) => { setZoomState(z); try { localStorage.setItem('rhe-paper-fit', z); } catch { /* private window */ } };
  const learner = draft.sections.filter((s) => s.audience === 'learner');
  const activeGroup = learner.find((s) => s.id === active)?.versionGroup;
  const shown = learner.filter((s) => !s.versionGroup || s.id === (s.versionGroup === activeGroup ? active : learner.find((x) => x.versionGroup === s.versionGroup)?.id));
  const ids = shown.map((s) => s.id).join(',');
  const activity = useMemo(() => publishedResourceToActivity({ ...draft, edition: draft.revision, publishedAt: 0, publishedBy: '' } as HubResourceEdition), [draft]);
  const tasks = useMemo(() => publishedTasks(activity, new Set(ids.split(','))).filter((t) => !t.hidden).map((t) => ({ ...t, id: t.id ?? t.anchor ?? '' }) as SheetTask), [activity, ids]);
  const [defaultCover, setDefaultCover] = useState('');
  useEffect(() => { if (!collection?.headerImage) void coverMarkup('preset:waves', '').then(setDefaultCover, () => {}); }, [collection?.headerImage]);
  const coverHtml = collection?.headerImage ? `<img src="${esc(collection.headerImage)}" alt="">` : defaultCover;
  const sheet = useSheet(draft.title, tasks, { classId: '', accent: collection?.paperAccent || collection?.accent || '#a06b50', className: 'Resource Hub', collectionName: collection?.title, level: draft.level, lessonStyle: lessonStyleOf(activity), coverHtml, qr: false }, true);
  if (!sheet) return null;
  if (!tasks.length) return <section className="sh-left" aria-label="The worksheet"><p className="rhe-preview-empty">Add a learner task to see the printed page.</p></section>;
  return (
    <PaperPane
      parts={sheet.parts}
      zoom={zoom}
      onZoom={setZoom}
      focus={active}
      blocks={tasks.filter((t) => sheet.byId[t.id]).map((t) => ({ id: t.id, on: t.id === active, html: sheet.byId[t.id].html, onClick: () => setActive(t.id), label: `Edit ${t.title || 'Untitled task'}` }))}
    />
  );
}
