import { saidOr } from '../lib/saidOr';
import { useEffect, useState } from 'react';
import { lessonStyleOf } from '../lib/lessonStyle';
import type { JSONContent } from '@tiptap/react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import { isHubCollection, type HubActivity } from './catalog';
import type { HubResourceEdition } from './hubEditorData';
import { cleanSuits } from './classFit';

type AuthoredPart = { id: string; title: string; audience: 'learner' | 'teacher'; lines: string[] };
const inlineText = (node: JSONContent | null | undefined): string => node ? [node.text ?? '', ...(node.content ?? []).map(inlineText)].join('') : '';
const linesOf = (node: JSONContent): string[] => {
  const out: string[] = [];
  const visit = (item: JSONContent) => {
    if (['paragraph', 'heading', 'tableRow'].includes(item.type ?? '')) {
      const text = inlineText(item).trim();
      if (text) out.push(text);
      return;
    }
    for (const child of item.content ?? []) visit(child);
  };
  visit(node);
  return out;
};

/** Published editions only; private draft documents are never subscribed to here. */
export function publishedResourceToActivity(edition: HubResourceEdition): HubActivity {
  const authoredParts: AuthoredPart[] = edition.sections.map(section => ({ id: section.id, title: section.title, audience: section.audience, lines: [section.instructions.trim(), ...linesOf(section.content)].filter(Boolean) }));
  const teacherNotes = authoredParts.filter(part => part.audience === 'teacher' && edition.sections.find(section => section.id === part.id)?.kind !== 'answer-key').flatMap(part => [part.title, ...part.lines]);
  const answerKey = authoredParts.filter(part => edition.sections.find(section => section.id === part.id)?.kind === 'answer-key').flatMap(part => [part.title, ...part.lines]);
  const worksheet = authoredParts.filter(part => part.audience === 'learner').flatMap(part => [part.title, ...part.lines]);
  return {
    id: edition.resourceType === 'lesson' ? `lesson-${edition.id}` : `${edition.collectionId}-${edition.number.padStart(3, '0')}`, number: edition.resourceType === 'lesson' ? '' : edition.number.padStart(3, '0'), collectionId: edition.collectionId, title: edition.title,
    kind: edition.resourceType === 'lesson' ? 'lesson' : 'worksheet', focus: edition.focus, level: edition.level, interaction: edition.interaction,
    minutes: edition.minutes, summary: edition.summary, prep: edition.prep, energy: edition.energy,
    mode: edition.mode, status: 'ready', publishedAt: edition.publishedAt, pages: [], tags: [edition.focus.toLowerCase(), edition.title.toLowerCase()],
    notes: [...teacherNotes, ...(answerKey.length ? ['Key and suggested answers', ...answerKey] : [])], worksheet,
    editorSections: edition.sections.map(section => ({ ...section })),
    lessonStyle: lessonStyleOf(edition),
    ...(edition.aim?.trim() ? { aim: edition.aim.trim() } : {}),
    ...(edition.description ? { description: edition.description } : {}),
    ...(edition.leadIn ? { leadIn: edition.leadIn } : {}),
    authoredParts,
    ...(edition.suits ? { suits: cleanSuits(edition.suits) } : {}),
    editionId: edition.id,
    ...(Number.isInteger(edition.edition) ? { edition: edition.edition } : {}),
  } as HubActivity;
}

export function usePublishedHubResources(): { items: HubActivity[] | null; error?: string } {
  const { user } = useAuth();
  const [items, setItems] = useState<HubActivity[] | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setItems(null); setError(undefined);
    if (!user) { setItems([]); return; }
    return onSnapshot(collection(db, 'resourceHubPublished'), snapshot => {
      // Only what is in one of the Hub's collections: anything filed elsewhere waits in Publishing.
      setItems(snapshot.docs.map(item => item.data() as HubResourceEdition).filter(edition => isHubCollection(edition.collectionId)).map(publishedResourceToActivity));
      setError(undefined);
    }, cause => { setItems([]); setError(saidOr(cause, 'We couldn’t load the published activities.')); });
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return { items, error };
}
