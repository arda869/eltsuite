import { createContext } from 'react';
import type { DocStyles } from '../documentLayout';

/** A Collab document being read (Viewing): what of its layout its text needs. Null in a lesson. */
export type DocLookValue = { headNumbers: string | null; styles?: DocStyles };
export const DocLook = createContext<DocLookValue | null>(null);
