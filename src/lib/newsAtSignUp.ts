// “ELT Suite news and tips”, asked where a teacher makes their account (SignIn.tsx). The account is made first and its profile a
// moment later (teacherProfile.ts), sometimes after a reload or a second try. The choice waits here for that account only: it is tied
// to the account the button on that form signed in, and nobody else’s sign-in in this browser finds it.
export type NewsChoice = { on: boolean; at: number };
const KEY = 'll.newsChoice', WAIT = 5000;
let asked: { choice: NewsChoice; who: Promise<string> } | null = null;

export function forgetNews() {
  asked = null;
  try { sessionStorage.removeItem(KEY); } catch { /* fine */ }
}
/** Signs in from the form for a new account, with what its box says. The newest press is the one that counts. */
export function withNews<T extends { user: { uid: string } }>(on: boolean, signIn: () => Promise<T>): Promise<T> {
  forgetNews();
  const done = signIn(), mine = { choice: { on, at: Date.now() }, who: done.then((c) => c.user.uid, () => '') };
  asked = mine;
  void mine.who.then((uid) => {
    if (asked !== mine) return;
    if (!uid) return forgetNews();
    try { sessionStorage.setItem(KEY, JSON.stringify({ uid, ...mine.choice })); } catch { /* the choice is still in this page */ }
  });
  return done;
}
/** What this new teacher chose, for their profile. null: the box wasn’t shown to them. */
export async function newsFor(uid: string): Promise<(NewsChoice & { from: 'signup' }) | null> {
  if (asked) {
    // Firebase says who is here just before the sign-in itself answers.
    const { choice, who } = asked, is = await Promise.race([who, new Promise<string>((r) => setTimeout(() => r(''), WAIT))]);
    if (is === uid) return { ...choice, from: 'signup' };
  }
  try {
    const x = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as ({ uid?: unknown } & Partial<NewsChoice>) | null;
    return x?.uid === uid && typeof x.on === 'boolean' && Number.isInteger(x.at) ? { on: x.on, at: x.at!, from: 'signup' } : null;
  } catch { return null; }
}
