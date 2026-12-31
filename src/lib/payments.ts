import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import type { Plan } from './plans';

// Paying for a plan, through Paddle. Paddle sells the plan, takes the payment and sends the receipt; no card detail comes
// to us. This page only asks: the plan changes when Paddle tells our server (functions/payments). Never shown in the
// iPhone app, which may not sell a plan or lead to a page that does (components/MyPlan.tsx).
export type Every = 'month' | 'year';
/** admin/payments, written by the server. With payments off it says only that. Amounts are pence, VAT included. */
export type PaySettings = { on: false } | { on: true; mode: 'sandbox' | 'live'; token: string; plans: Partial<Record<Plan, Record<Every, number>>> };
/** payments/{uid}, written by the server: what this teacher pays for. Dates are milliseconds. */
export type Paid = { env?: 'sandbox' | 'live'; plan: Plan | ''; every: Every | ''; status: string; running: boolean; currency: string | null; until: number | null; next: number | null; ending: number | null; free: number | null; updatedAt: number };

function useOne<T>(path: [string, string] | null) {
  const [v, setV] = useState<T | null | undefined>(undefined), [a, b] = path ?? ['', ''];
  useEffect(() => (a && b ? onSnapshot(doc(db, a, b), (s) => setV((s.data() as T | undefined) ?? null), () => setV(null)) : undefined), [a, b]);
  return v;
}
/** undefined while it loads. */
export const usePaySettings = () => useOne<PaySettings>(['admin', 'payments']);
export const usePaid = (uid?: string) => useOne<Paid>(uid ? ['payments', uid] : null);

export const askPayments = async <T,>(data: Record<string, unknown>): Promise<T> => (await httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), 'teacherPayments', { timeout: 60000 })(data)).data;
/** Paddle's amounts are in a currency's smallest unit: £5 is 500. */
export function money(minor: number, currency = 'GBP') {
  const digits = new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2, n = minor / 10 ** digits;
  return n.toLocaleString('en-GB', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : digits });
}
export const onDay = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

type PaddleJs = {
  Environment: { set: (e: 'sandbox') => void };
  Initialize: (o: { token: string; eventCallback: (e: { name?: string }) => void }) => void;
  Checkout: { open: (o: { transactionId: string; settings: Record<string, unknown> }) => void };
};
let ready: Promise<PaddleJs> | null = null, hear: (name: string) => void = () => {};
/** Paddle's own payment window. It has to come from Paddle's address, and is fetched only when somebody goes to pay. */
export function loadPaddle(pay: Extract<PaySettings, { on: true }>, onEvent: (name: string) => void) {
  hear = onEvent;
  ready ??= new Promise<PaddleJs>((done, fail) => {
    const there = () => (window as { Paddle?: PaddleJs }).Paddle, start = () => {
      const p = there();
      if (!p) return fail(Error('Paddle did not load.'));
      if (pay.mode === 'sandbox') p.Environment.set('sandbox');
      p.Initialize({ token: pay.token, eventCallback: (e) => hear(e?.name ?? '') });
      done(p);
    };
    if (there()) return start();
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.onload = start;
    s.onerror = () => { s.remove(); fail(Error('Paddle did not load.')); };
    document.head.append(s);
  }).catch((e) => { ready = null; throw e; });
  return ready;
}
