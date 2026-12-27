import { createContext, type ReactNode } from 'react';
import type { PageSize } from '../pdfData';

/** What is drawn over the pages of a PDF in a task: the learner's own pen and their teacher's (Pen.tsx). */
export const OnPdf = createContext<((pages: PageSize[]) => ReactNode) | null>(null);
