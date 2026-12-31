// The survey jobs that translate, with a small word list for AI: the server's own choosing, checking and keeping round it.
// What isn't in the list comes back in brackets with its language, so a test sees that it went through.
type Lines = { n: number; text: string; about?: string }[];
const LINES: Record<string, Record<string, string>> = {
  tr: { 'What do you think of our lessons?': 'Derslerimiz hakkında ne düşünüyorsunuz?', 'It takes two minutes.': 'İki dakika sürer.', 'How do you feel about the lessons?': 'Dersler hakkında ne hissediyorsunuz?', 'What do you want to do more?': 'Neyi daha çok yapmak istersiniz?', Speaking: 'Konuşma', Listening: 'Dinleme', Reading: 'Okuma', Writing: 'Yazma', 'Two answers at most': 'En fazla iki cevap', 'How much do you agree?': 'Ne kadar katılıyorsunuz?', 'I speak enough in class': 'Derste yeterince konuşuyorum', 'The homework helps me': 'Ödevler bana yardımcı oluyor', Disagree: 'Katılmıyorum', 'Not sure': 'Emin değilim', Agree: 'Katılıyorum', 'What would make the lessons better?': 'Dersleri ne daha iyi yapar?', 'Anything else you want to say?': 'Söylemek istediğiniz başka bir şey var mı?', 'Thank you': 'Teşekkür ederiz', 'Too easy': 'Çok kolay', 'Too hard': 'Çok zor' },
  ar: { 'What do you think of our lessons?': 'ما رأيك في دروسنا؟', 'It takes two minutes.': 'يستغرق دقيقتين.', 'How do you feel about the lessons?': 'ما شعورك تجاه الدروس؟', 'What do you want to do more?': 'ما الذي تريد أن تفعله أكثر؟', Speaking: 'التحدث', Listening: 'الاستماع', Reading: 'القراءة', Writing: 'الكتابة', 'Two answers at most': 'إجابتان على الأكثر', 'How much do you agree?': 'إلى أي مدى توافق؟', 'I speak enough in class': 'أتحدث بما يكفي في الصف', 'The homework helps me': 'الواجب المنزلي يساعدني', Disagree: 'لا أوافق', 'Not sure': 'لست متأكدًا', Agree: 'أوافق', 'What would make the lessons better?': 'ما الذي يجعل الدروس أفضل؟', 'Anything else you want to say?': 'هل تريد أن تقول شيئًا آخر؟', 'Thank you': 'شكرًا لك', 'Too easy': 'سهل جدًا', 'Too hard': 'صعب جدًا' },
};
const SAID: Record<string, [string, string]> = {
  'Daha çok konuşmak istiyorum.': ['tr', 'I want to speak more.'], 'Ödevler çok zor.': ['tr', 'The homework is too hard.'], 'Oyunları seviyorum.': ['tr', 'I love the games.'], 'Dersler çok güzel.': ['tr', 'The lessons are very good.'], 'Daha az test olsun.': ['tr', 'Let there be fewer tests.'], 'أريد أن أتحدث أكثر.': ['ar', 'I want to speak more.'], 'Más juegos, por favor.': ['es', 'More games, please.'],
};
export async function translateWith(job: string, db: any, uid: string, d: any) {
  const pause = () => new Promise((r) => window.setTimeout(r, 30));
  if (sessionStorage.getItem('mockTranslateFails')) throw Object.assign(Error('We couldn’t translate the survey just now. Try again in a moment. Your survey hasn’t changed.'), { code: 'unavailable' });
  if (job === 'surveyTranslate') {
    const [T, M] = await Promise.all([import('../../functions/surveys/translation.js'), import('../../functions/surveys/model.js')]), file = await db.doc(`sharedDocs/${d.id}`).get(), survey = M.cleanSurvey(file.get('survey')), lines: Record<string, [string, string]> = {}, seen: Lines = [];
    let left = 0;
    for (const part of T.draftParts(survey, file.get('title') ?? '', d.code, d.only)) {
      const input = T.draftInput(survey, d.code, part), value = { lines: input.lines.map((l: Lines[number]) => ({ n: l.n, text: LINES[d.code]?.[l.text] ?? `[${d.code}] ${l.text}` })) }, got = T.checkDraft(value, part);
      seen.push(...input.lines); localStorage.setItem('mockSurveyLinesSaid', JSON.stringify(value));
      for (const l of part) if (got[l.key]) lines[l.key] = [l.mark, got[l.key]]; else left++;
    }
    localStorage.setItem('mockSurveyLines', JSON.stringify(seen)); await pause();
    return { lines, left };
  }
  // The same work as functions/surveys/said-job.js, without what an AI job costs.
  const [S, P] = await Promise.all([import('../../functions/surveys/core.js') as Promise<any>, import('../../functions/surveys/said.js') as Promise<any>]), caller = { uid, token: {} };
  if (!(await S.mayStart(db, caller, d.id))) return { done: 0 };
  if (d.again) await S.tryAgain(db, caller, d.id);
  let done = 0;
  for (let i = 0; i < 4; i++) {
    const due = await S.takeDue(db, d.id); if (!due) break;
    for (const part of P.saidParts(due.texts, due.clean)) {
      const input = P.saidInput(part, due.to), sent = JSON.parse(localStorage.getItem('mockSurveySaid') ?? '[]'); localStorage.setItem('mockSurveySaid', JSON.stringify([...sent, ...input.answers.map((a: { text: string }) => a.text)]));
      const got = P.checkSaid({ answers: input.answers.flatMap((a: { n: number; text: string }) => (/xyzzy/.test(a.text) ? [] : [{ n: a.n, language: SAID[a.text]?.[0] ?? 'en', text: SAID[a.text]?.[1] ?? '' }])) }, part, due.to), missed = part.filter((x: { key: string }) => !got[x.key]);
      await S.keepSaid(db, d.id, due.to, { ...got, ...Object.fromEntries(missed.map((x: { key: string }) => [x.key, { f: 3 }])) }); done += part.length - missed.length;
    }
    await S.dueAgain(db, d.id, { why: 'more', later: 0 });
  }
  return { done };
}
