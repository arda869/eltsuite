import { collectionFor, type HubActivity } from './catalog';
import type { HubResourceEdition } from './hubEditorData';
import type { PublicHubCard } from './hubPublicShelf';
import { drawSmallPages } from './pagePictures';
import { publishedResourceToActivity } from './usePublishedHubResources';

/** A card on the public shelf as an activity: all of it when it is open to visitors, else its first task. */
export const activityOfCard = (card: PublicHubCard): HubActivity => publishedResourceToActivity({
  ...card, energy: 2, revision: 0, publishedBy: '', sections: card.sections ?? (card.preview ? [card.preview] : []),
} as unknown as HubResourceEdition);

/** The first printed page of a card whose picture isn't saved yet, drawn here with the print's own code. */
export async function drawPublicPage(card: PublicHubCard): Promise<string | null> {
  return (await drawSmallPages(activityOfCard(card), collectionFor(card.collectionId)))?.pages[0] ?? null;
}
