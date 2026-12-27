import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { useMyOrg } from './admin';
import type { PicSource } from '../editor/PictureSearch';

// Stock pictures (functions/stock/search.js). Our server does the searching and fetches the chosen picture:
// this browser never holds a key or asks a stock library for anything but the small pictures it shows.

// admin/stock says which libraries have a key, and nothing about the key itself.
export function useStockOn(teacher: boolean) {
  const org = useMyOrg();
  const [set, setSet] = useState(false);
  useEffect(() => {
    if (!teacher) return;
    return onSnapshot(
      doc(db, 'admin', 'stock'),
      (s) => setSet(Object.values((s.data()?.services ?? {}) as Record<string, { set?: boolean }>).some((x) => x?.set === true)),
      () => setSet(false),
    );
  }, [teacher]);
  return teacher && set && org?.policy?.stock !== false;
}

type Result = { id: string; service: string; source: string; from: string; title: string; by: string; page: string; thumb: string; w: number; h: number; credit: string; seconds?: number; preview?: string };
const call = async <T,>(name: 'stockSearch' | 'stockCopy', data: unknown): Promise<T> => (await httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), name, { timeout: 305000 })(data)).data;
// The server's own words when it gave a reason; otherwise we couldn't reach it.
const say = (e: unknown, other: string) => {
  const { message, details } = (e ?? {}) as { message?: string; details?: { reason?: string } };
  return details?.reason && message ? message : other;
};
const HOMES: Record<string, string> = { Pixabay: 'https://pixabay.com/', Pexels: 'https://www.pexels.com/' };

export const STOCK: PicSource = {
  label: 'Search stock pictures',
  shortest: 2,
  search: async (q, page, kind) => {
    const { pictures, more } = await call<{ pictures: Result[]; more: boolean }>('stockSearch', { words: q, page, kind });
    return { more, pics: pictures.map((p) => ({ id: p.service + ':' + p.id, title: p.title, thumb: p.thumb, url: p.page, credit: p.credit, w: p.w, h: p.h, from: p.source, by: p.by, copy: { from: p.from, id: p.id }, seconds: p.seconds, preview: p.preview })) };
  },
  get: async (p) => {
    const { type, data } = await call<{ type: string; data: string }>('stockCopy', p.copy);
    return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });
  },
  homes: HOMES,
  none: (q) => `No stock for “${q}”. Try another word.`,
  failed: (e) => say(e, 'We couldn’t reach the stock library just now. Check your connection and try again.'),
  notAdded: (e) => say(e, 'We couldn’t add this picture. Try another one.'),
};

// For a video: videos first, then pictures. What is chosen goes straight into the teacher's video library, with its credit.
export type StockAsset = { id: string; name: string; kind: 'video' | 'image'; duration: number; credit: string };
export const STOCK_FOR_VIDEO: PicSource = { ...STOCK, label: 'Search stock videos and pictures', kinds: ['video', 'photo', 'drawing'], notAdded: (e) => say(e, 'We couldn’t add that just now. Try another one. Your video is still here.') };
export const stockForVideo = async (p: { copy?: { from: string; id: string } }) => (await call<{ asset: StockAsset }>('stockCopy', { ...p.copy, to: 'video' })).asset;
