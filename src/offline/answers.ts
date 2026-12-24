import { createContext } from 'react';
import type { Response, Responses } from '../lib/questions';

/** In a downloaded lesson the screen is the only device there is: what has been played on it in this task. Nothing is saved or marked. */
export const OfflineAnswers = createContext<{ responses: Responses; write: (id: string, value: Response) => void } | null>(null);
