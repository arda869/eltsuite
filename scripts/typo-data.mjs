// Makes public/typos/en.txt, what the typo fixer knows (src/spelling/fixEngine.ts). Run it again after a change to the
// engine or to the words below, then test/typo-measure.mjs:
//   node scripts/typo-data.mjs <folder>
// The folder holds, unpacked, what it is made from. None of them is a dependency of the site:
//   sym/        symspellpy 6.10.2 (pip download symspellpy; unzip)       MIT: how common words and pairs of words are
//   scowl/      wordlist-english 1.2.1 (npm pack; tar xzf)               SCOWL: rarer words, never to be "fixed"
//   tr/         dictionary-tr 2.0.0 (npm pack; tar xzf)                  MIT: Turkish words, the same
//   faker/      @faker-js/faker 10.6.0 (npm pack; tar xzf)               MIT: first names and surnames, the same
//   never.txt   words never to put in anybody's text, one a line, with * for any ending. Only their hashes are kept.
// The licences are in public/typos/licence.txt.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { fixData, formsOf } from '../src/spelling/fixData.ts';
import { Fixer, hash } from '../src/spelling/fixEngine.ts';

const from = resolve(process.argv[2] ?? '.'), read = (f) => readFileSync(join(from, f), 'utf8'), COMMON = 20000, PAIRS = 45000;
const spelling = ['en-GB', 'en-US', 'en-AU', 'en-CA'].map((v) => [readFileSync(`public/spelling/${v}.aff`, 'utf8'), readFileSync(`public/spelling/${v}.dic`, 'utf8')]);
const forms = spelling.map(([a, d]) => formsOf(a, d)), any = new Set(forms.flatMap((f) => [...f.real]));

// Words teachers and learners write that a dictionary of English may not have.
const OURS = `vocab ielts toefl toeic cefr realia wordwall kahoot quizlet padlet flashcard flashcards gapfill gapfills cloze minigame minigames collab worksheet worksheets coursebook coursebooks photocopiable photocopiables
 prelistening prereading postreading prewriting microteaching scaffolded scaffolding concordancer concordancers lexis lexical schwa phonics digraph digraphs blends realias pairwork groupwork classwork boardwork teamwork kinesthetic
 dictogloss jigsaw ppp tbl tblt clil esl efl esol eap tefl tesol celta delta dogme ict emi stt ttt ccq ccqs icq icqs mfp sts ss sb sth smth smb adj adv prep conj pron det colloc phr syn ant pls plz thx ty np idk omg lol lmao btw imo tbh brb
 gonna wanna gotta kinda sorta dunno lemme gimme cuz coz cos ur u r k ok okay yeah yep yup nope nah hmm hm umm um uh huh haha hahaha hehe wow aww aw oops ooh yay hey hiya yo sup bro sis mum mums mom moms grandma grandpa granddad
 emoji emojis selfie selfies vlog vlogs vlogger blogger bloggers podcast podcasts screenshot screenshots hashtag hashtags wifi app apps meme memes youtuber youtubers tiktok instagram whatsapp youtube netflix spotify google zoom skype
 minecraft roblox fortnite playstation xbox chatbot chatbots chatgpt ai vr online offline login logout signup username usernames upload uploads autosave dropdown checkbox textbox website webpage smartphone smartphones ebook ebooks edtech
 parkour vegan vegans kebab kebabs baklava ayran simit lokum borek kofte dolma sushi ramen tofu hummus falafel latte barista crepe tiramisu taco tacos burrito nacho nachos boba matcha kimchi
 hijab ramadan eid iftar diwali hanukkah kwanzaa bayram abla abi hoca hocam teyze amca
 staycation staycations glamping brunch bestie besties bff frenemy hangry infodump crush crushes binge spoiler spoilers cosplay anime manga kpop kdrama sitcom sitcoms biopic biopics remix
 preteach preteaching reteach reteaching recap recaps recapping icebreaker icebreakers handout handouts whiteboard whiteboards iwb mcq mcqs mc tf unscramble unscrambled miscue lexeme morpheme morphemes phoneme phonemes grapheme graphemes allophone
 comparatives superlatives conditionals gerund gerunds infinitives participles determiners quantifiers intensifiers countables uncountables collocate collocates collocations minimal
 hw cw pg pgs yr yrs hr hrs min mins sec secs kg km cm mm ml tel fri sat mon tue tues wed thu thur thurs jan feb mar apr jun jul aug sept oct nov dec approx incl excl max info demo demos intro outro sim sims exam exams`.split(/\s+/);
// Everyday words of other languages that a lesson may have, in plain letters. Turkish comes from its own dictionary.
const ABROAD = `merhaba selam tamam evet hayir tesekkurler tesekkur nasilsin nasilsiniz iyi iyiyim guzel cok ben sen biz siz onlar kitap kalem okul ogrenci ogretmen ders odev soru cevap kelime cumle ingilizce turkce gunaydin lutfen ve ama icin bir iki uc dort bes alti yedi sekiz dokuz degil var yok bugun yarin dun simdi sonra once arkadas anne baba kardes masa kapi araba elma ekmek
 hola buenos buenas dias tardes noches gracias adios por favor como estas bien mal muy mucho muchos poco amigo amiga amigos casa perro gato libro libros escuela profesor profesora maestro clase tarea palabra palabras pregunta respuesta ejemplo hacer tener querer poder decir donde cuando porque quien cual esto esta este estos ella ellos nosotros usted ustedes hermano hermana madre padre hijo hija agua leche queso manzana lunes martes miercoles jueves viernes sabado domingo
 bonjour bonsoir salut merci beaucoup sil vous plait oui non avec sans pour dans mais aussi tres bien ecole livre maison chien chat fromage voiture eleve professeur mot mots phrase exemple devoirs leçon lundi mardi mercredi jeudi vendredi samedi dimanche je tu il elle nous ils elles mon ton sa ses leur
 guten morgen tag abend danke bitte ja nein nicht auch oder aber und ich du er sie wir ihr mein dein haus hund katze buch schule lehrer schuler wort worter satz beispiel aufgabe hausaufgaben frage antwort heute morgen gestern montag dienstag mittwoch donnerstag freitag samstag sonntag apfel brot wasser milch
 ciao buongiorno buonasera grazie prego scusa come stai bene molto libro scuola casa cane gatto parola parole frase esempio compito domanda risposta oggi domani ieri mela pane acqua latte lunedi martedi mercoledi giovedi venerdi sabato domenica ragazzo ragazza
 ola bom dia boa tarde noite obrigado obrigada voce voces nao sim com sem para mas tambem escola livro cachorro palavra palavras exemplo tarefa pergunta resposta hoje amanha ontem segunda terca quarta quinta sexta
 privet spasibo da net kak dela khorosho pozhaluysta marhaba shukran habibi inshallah yalla konnichiwa arigato sayonara sensei senpai annyeong kamsahamnida xiexie nihao dzien dobry dziekuje tak nie prosze szkola ksiazka slowo ahoj dekuji ano dobry den szia koszonom igen nem`.split(/\s+/);

const two = new Set('of to in is on by it or be at as an we us if my do no he up so am me go hi oh ok ah ex pm'.split(' '));
const common = [];
for (const l of read('sym/symspellpy/frequency_dictionary_en_82_765.txt').replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const w = l.split(' ')[0];
  if (common.length < COMMON && any.has(w) && (w.length > 2 || two.has(w) || w === 'a' || w === 'i') && !(w in { ed: 1, fro: 1, cant: 1, wont: 1 })) common.push(w);
}
// Everyday words the web says less often than people do.
for (const [w, at] of Object.entries({ "don't": 150, "it's": 90, "i'm": 120, "can't": 250, "didn't": 300, "doesn't": 350, "that's": 200, "you're": 250, "let's": 400, "isn't": 500, "won't": 500, "i've": 300, "i'll": 300, "there's": 400, learner: 1500, learners: 1200, sentence: 1500, sentences: 1300, homework: 1200, worksheet: 2500, vocabulary: 2000, grammar: 1800, tomorrow: 1300, yesterday: 1400, exercise: 1100, partner: 1200, lesson: 1000, lessons: 1000, listen: 1100, sorry: 1300, thanks: 700, forgot: 2200, finished: 1500, teacher: 900 })) {
  const had = common.indexOf(w); if (had >= 0) common.splice(had, 1);
  common.splice(at, 0, w);
}
common.length = COMMON;
const at = new Map(common.map((w, i) => [w, i]));

// Pairs: those that say most about the second word, given the first.
const total = new Map(), rows = [];
for (const l of read('sym/symspellpy/frequency_bigramdictionary_en_243_342.txt').replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const [a, b, n] = l.split(' '); if (!at.has(a) || !at.has(b)) continue;
  rows.push([a, b, +n]); total.set(a, (total.get(a) ?? 0) + +n);
}
rows.sort((x, y) => y[2] - x[2]);
const next = new Map();
for (const [a, b] of rows.slice(0, PAIRS)) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }

const rude = new RegExp('^(?:' + read('never.txt').split('\n').filter(Boolean).map((w) => w.trim().replace('*', '.*')).join('|') + ')$'), never = [...any].filter((w) => rude.test(w)).map((w) => hash(w).toString(36));
const file = (known) => `# What the typo fixer knows. Made by scripts/typo-data.mjs; the licences are in licence.txt.\n${common.join(' ')}\n${[...known].sort().join(' ')}\n${never.join(' ')}\n${[...next].map(([a, bs]) => at.get(a).toString(36) + ' ' + bs.map((b) => at.get(b).toString(36)).join(' ')).join('\n')}\n`;

// Only the words the fixer would otherwise change, or be close to changing, are worth keeping.
const fold = (w) => w.toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), plain = (w) => /^[a-z]{3,}$/.test(w);
const names = new Set();
{
  const { allLocales } = await import(resolve(from, 'faker/dist/index.js'));
  const walk = (x) => { if (typeof x === 'string') { for (const w of x.split(/[\s-]/)) { const f = fold(w); if (plain(f)) names.add(f); } } else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if ('value' in x) walk(x.value); else Object.values(x).forEach(walk); } };
  for (const l of ['en', 'en_GB', 'en_IN', 'en_NG', 'tr', 'es', 'es_MX', 'fr', 'de', 'it', 'pl', 'ru', 'uk', 'pt_BR', 'pt_PT', 'nl', 'sv', 'nb_NO', 'da', 'fi', 'cs_CZ', 'sk', 'ro', 'hu', 'hr', 'id_ID', 'vi', 'ar', 'az', 'zh_CN', 'ja', 'ko'].map((k) => allLocales[k]).filter(Boolean)) { const p = l.person ?? {}; walk(p.first_name); walk(p.last_name); }
}
const turkish = new Set(read('tr/index.dic').split('\n').slice(1).map((l) => fold(l.split('/')[0].trim())).filter(plain));
const scowl = new Set([10, 20, 35, 40, 50, 55, 60, 70].flatMap((n) => ['english', 'british', 'american', 'australian', 'canadian'].flatMap((v) => JSON.parse(read(`scowl/${v}-words-${n}.json`)))).filter((w) => /^[a-z']+$/.test(w)));
const known = new Set([...OURS, ...ABROAD.map(fold)].filter((w) => /^[a-z]+$/.test(w)));
const risky = (words, sure, spellings = spelling.slice(0, 1)) => {
  let n = 0;
  for (const [a, d] of spellings) {
    const f = new Fixer(fixData(a, d, file(known)));
    for (const w of words) { if (known.has(w)) continue; const out = f.find({ word: w, before: ['that'] }); if (out || (f.last && f.last.p > sure)) { known.add(w); n++; } }
  }
  return n;
};
let said = {};
// A word of one English is a word everywhere: colour is left alone in American English, and color in British.
if (!process.argv.includes('--quick')) said = { variants: risky([...any].filter((w) => !forms.every((f) => f.real.has(w))), 0.5, spelling), scowl: risky([...scowl].filter((w) => !any.has(w)), 0.6), names: risky(names, 0.8), turkish: risky([...turkish].filter((w) => w.length < 11), 0.88) };
// These are typos far more often than they are words.
for (const w of 'teh hte adn taht thsi ot fo nad'.split(' ')) known.delete(w);
mkdirSync('public/typos', { recursive: true });
const out = file(known);
writeFileSync('public/typos/en.txt', out);
console.log({ ...said, known: known.size, common: common.length, pairs: Math.min(PAIRS, rows.length), kb: Math.round(out.length / 1024), gzip: Math.round(gzipSync(out).length / 1024) });
