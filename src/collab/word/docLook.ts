import { createContext } from 'react';

/** A Collab document being read (Viewing): what of its layout its text needs. Null in a lesson. */
export type DocLookValue = { headNumbers: string | null };
export const DocLook = createContext<DocLookValue | null>(null);
