import { HubPagePic } from '../resourceHub/HubPagePic';
import { TemplatePage } from '../startPages/Preview';
import type { ReadyLesson } from './readyList';

/** A ready lesson's own first page. */
export default function ReadyPicture({ x }: { x: ReadyLesson }) {
  return x.hub ? <HubPagePic activity={x.hub} collection={x.of} look="card" /> : x.template ? <TemplatePage t={x.template} /> : null;
}
