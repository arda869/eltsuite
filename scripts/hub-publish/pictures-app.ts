// The app's own code that draws the Resource Hub's small pictures, for scripts/hub-pictures.mjs, which
// bundles this file for a browser with firebase left out: a published copy carries its own pictures.
import type { HubCollection } from '../../src/resourceHub/catalog';
import { collectionFor, isHubCollection } from '../../src/resourceHub/catalog';
import type { HubResourceEdition } from '../../src/resourceHub/hubEditorData';
import { picturesNow, picturesToSave, publicPicture } from '../../src/resourceHub/pagePictures';
import { publishedResourceToActivity } from '../../src/resourceHub/usePublishedHubResources';

const world = window as unknown as { hubPictures: unknown; hubPicturesOutside?: string };
const collection = (edition: HubResourceEdition, published: Partial<HubCollection>[]) => ({ ...collectionFor(edition.collectionId)!, ...published.find(item => item.id === edition.collectionId) });
/** Runs it, and refuses the result if it asked for anything this page doesn't have (a recording's details). */
const alone = async <T,>(work: () => Promise<T>): Promise<T> => {
  world.hubPicturesOutside = undefined;
  const made = await work();
  if (world.hubPicturesOutside) throw new Error('outside');
  return made;
};
world.hubPictures = {
  known: (edition: HubResourceEdition) => isHubCollection(edition.collectionId),
  now: (edition: HubResourceEdition, published: Partial<HubCollection>[]) => alone(() => picturesNow(publishedResourceToActivity(edition), collection(edition, published))),
  make: (edition: HubResourceEdition, published: Partial<HubCollection>[]) => alone(async () => {
    const saved = await picturesToSave(publishedResourceToActivity(edition), collection(edition, published), edition.edition);
    return saved && { saved, visitor: publicPicture(saved, edition.publishedAt) };
  }),
};
