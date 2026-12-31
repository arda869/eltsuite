// The languages a survey can be in, for its page, its settings and the server. A name in the language itself is what people
// choose from; the English one is what its maker reads.
// `page: true`: the page's own words (Start, Next, the line about names…) are in src/surveys/words/<code>.json. For the others
// they are part of the survey's own translation, and the lines about names and privacy stay in English under them.
const L = (code, name, own, more = {}) => ({ code, name, own, ...more });
const PAGE = { page: true }, RTL = { rtl: true };
export const LANGUAGES = [
  L('en', 'English', 'English', PAGE), L('ar', 'Arabic', 'العربية', { ...PAGE, ...RTL }), L('zh', 'Chinese (Simplified)', '简体中文', PAGE), L('fr', 'French', 'Français', PAGE), L('de', 'German', 'Deutsch', PAGE),
  L('el', 'Greek', 'Ελληνικά', PAGE), L('hi', 'Hindi', 'हिन्दी', PAGE), L('id', 'Indonesian', 'Bahasa Indonesia', PAGE), L('it', 'Italian', 'Italiano', PAGE), L('ja', 'Japanese', '日本語', PAGE),
  L('ko', 'Korean', '한국어', PAGE), L('fa', 'Persian', 'فارسی', { ...PAGE, ...RTL }), L('pl', 'Polish', 'Polski', PAGE), L('pt', 'Portuguese', 'Português', PAGE), L('ro', 'Romanian', 'Română', PAGE),
  L('ru', 'Russian', 'Русский', PAGE), L('es', 'Spanish', 'Español', PAGE), L('tr', 'Turkish', 'Türkçe', PAGE), L('uk', 'Ukrainian', 'Українська', PAGE), L('ur', 'Urdu', 'اردو', { ...PAGE, ...RTL }), L('vi', 'Vietnamese', 'Tiếng Việt', PAGE),
  L('af', 'Afrikaans', 'Afrikaans'), L('sq', 'Albanian', 'Shqip'), L('am', 'Amharic', 'አማርኛ'), L('hy', 'Armenian', 'Հայերեն'), L('az', 'Azerbaijani', 'Azərbaycanca'), L('eu', 'Basque', 'Euskara'), L('be', 'Belarusian', 'Беларуская'),
  L('bn', 'Bengali', 'বাংলা'), L('bs', 'Bosnian', 'Bosanski'), L('bg', 'Bulgarian', 'Български'), L('my', 'Burmese', 'မြန်မာ'), L('ca', 'Catalan', 'Català'), L('zh-Hant', 'Chinese (Traditional)', '繁體中文'), L('hr', 'Croatian', 'Hrvatski'),
  L('cs', 'Czech', 'Čeština'), L('da', 'Danish', 'Dansk'), L('prs', 'Dari', 'دری', RTL), L('nl', 'Dutch', 'Nederlands'), L('et', 'Estonian', 'Eesti'), L('fil', 'Filipino', 'Filipino'), L('fi', 'Finnish', 'Suomi'), L('gl', 'Galician', 'Galego'),
  L('ka', 'Georgian', 'ქართული'), L('gu', 'Gujarati', 'ગુજરાતી'), L('ha', 'Hausa', 'Hausa'), L('he', 'Hebrew', 'עברית', RTL), L('hu', 'Hungarian', 'Magyar'), L('is', 'Icelandic', 'Íslenska'), L('ga', 'Irish', 'Gaeilge'),
  L('kn', 'Kannada', 'ಕನ್ನಡ'), L('kk', 'Kazakh', 'Қазақша'), L('km', 'Khmer', 'ខ្មែរ'), L('ku', 'Kurdish (Kurmanji)', 'Kurdî'), L('ckb', 'Kurdish (Sorani)', 'کوردی', RTL), L('ky', 'Kyrgyz', 'Кыргызча'), L('lo', 'Lao', 'ລາວ'),
  L('lv', 'Latvian', 'Latviešu'), L('lt', 'Lithuanian', 'Lietuvių'), L('mk', 'Macedonian', 'Македонски'), L('ms', 'Malay', 'Bahasa Melayu'), L('ml', 'Malayalam', 'മലയാളം'), L('mt', 'Maltese', 'Malti'), L('mr', 'Marathi', 'मराठी'),
  L('mn', 'Mongolian', 'Монгол'), L('ne', 'Nepali', 'नेपाली'), L('nb', 'Norwegian', 'Norsk'), L('ps', 'Pashto', 'پښتو', RTL), L('pa', 'Punjabi', 'ਪੰਜਾਬੀ'), L('sr', 'Serbian', 'Српски'), L('si', 'Sinhala', 'සිංහල'), L('sk', 'Slovak', 'Slovenčina'),
  L('sl', 'Slovenian', 'Slovenščina'), L('so', 'Somali', 'Soomaali'), L('sw', 'Swahili', 'Kiswahili'), L('sv', 'Swedish', 'Svenska'), L('tg', 'Tajik', 'Тоҷикӣ'), L('ta', 'Tamil', 'தமிழ்'), L('te', 'Telugu', 'తెలుగు'), L('th', 'Thai', 'ไทย'),
  L('ti', 'Tigrinya', 'ትግርኛ'), L('tk', 'Turkmen', 'Türkmençe'), L('ug', 'Uyghur', 'ئۇيغۇرچە', RTL), L('uz', 'Uzbek', 'Oʻzbekcha'), L('cy', 'Welsh', 'Cymraeg'), L('yo', 'Yoruba', 'Yorùbá'), L('zu', 'Zulu', 'isiZulu'),
];
const BY = new Map(LANGUAGES.map(l => [l.code, l]));
export const MOST_LANGUAGES = 12;
/** The languages a survey can be offered in now. A code joins English here only when a native speaker has read that language's words in
 *  src/surveys/words, above all the lines about names and anonymity (the owner's rule). Until then nothing offers it, and a survey
 *  that has it isn't sent in it. Tests open them all. When the first one opens, update Schwa's answer 'survey-languages'. */
export const openLanguages = new Set(['en']);
export const isOpen = code => openLanguages.has(code);
export const isLanguage = code => BY.has(code);
export const languageName = code => BY.get(code)?.name ?? '';
export const ownName = code => BY.get(code)?.own ?? '';
export const hasPage = code => BY.get(code)?.page === true;
export const dirOf = code => (BY.get(code)?.rtl ? 'rtl' : 'ltr');

// ------------------------------------------------------------------ two languages together

/** What somebody sees: one language, or two together, the first one large (“en+tr”). */
export const pairOf = view => { const [a, b] = String(view ?? '').split('+'); return [a, b]; };
export const viewWords = (view, name = languageName) => pairOf(view).filter(Boolean).map(name).join(' and ');
/** The first of these languages a browser asks for, or ''. */
export function firstOf(codes, asked) {
  for (const x of asked ?? []) {
    const t = String(x).toLowerCase(), hant = /^zh-(hant|tw|hk|mo)/.test(t), base = { iw: 'he', in: 'id', no: 'nb', nn: 'nb', tl: 'fil' }[t.split('-')[0]] ?? t.split('-')[0];
    const got = [...(hant ? ['zh-Hant'] : []), t, base].find(c => codes.includes(c));
    if (got) return got;
  }
  return '';
}

// ------------------------------------------------------------------ plain English

// So nothing in plain English is sent to be translated. Only the commonest words: an answer that isn't clearly English goes to
// AI, which says that it is.
const COMMON = new Set(('the a an and or but if so because i you he she it we they me my your our their his her its this that these those there here is are was were be been being am do does did done dont don’t doesnt can cant could would will wont should must may might have has had not no yes ok okay to of in on at for from with without about by as into over after before than then when where what which who why how all any some more most less much many few little very too also just only really good great nice fine bad better best like love enjoy enjoyed help helps helpful learn learned learning lesson lessons class classes teacher teachers student students english speak speaking talk talking listen listening read reading write writing grammar words word vocabulary practice practise homework game games work time week day days year people think feel want need make made more would please thank thanks nothing none everything something always never sometimes often other others new long short easy difficult hard fun interesting boring useful one two three').split(' '));
/** Whether this is plainly English: nothing to translate either way when it has no words. */
export function looksEnglish(t) {
  const s = String(t ?? '').toLowerCase().replace(/\[(name|number|link|email)\]/g, ' ');
  if (!/\p{L}/u.test(s)) return true;
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(s)) return false;
  const words = s.replace(/[’']/g, '').match(/\p{L}+/gu) ?? [];
  if (/[^a-zé’'\P{L}]/u.test(s)) return false;
  const known = words.filter(w => COMMON.has(w)).length;
  return words.length <= 2 ? known === words.length : known / words.length >= 0.45;
}
