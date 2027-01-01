// Makes public/holidays: the public holidays the Calendar offers as days without lessons (src/lib/publicHolidays.ts).
//   node scripts/public-holidays.mjs [--package <folder of date-holidays>] [--from 2027] [--years 6] [--out public/holidays]
// The dates come from the open package date-holidays, which is only used here: nobody's browser gets it, and no service is
// asked. Run it again when the package is updated or the years run out. The package's data is CC BY-SA 4.0, and so are the
// files made here (public/holidays/LICENSE.txt).
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- what is left out, added or called something else

/** “Bank” days are mostly for banks only. These are days off for nearly everyone, by law or by custom. */
const BANK = { AX: /^(Midsummer|Christmas) Eve/, BL: /^Good Friday/, BM: /./, BR: /./, CA: /^Nunavut/, CH: /^(?!Monday)/, FI: /^(Midsummer|Christmas) Eve/, FR: /^Good Friday/, IE: /substitute/, SE: /./ };
/** Called public holidays by the package, but not days off for everyone. */
const NOT_OFF = { AE: /^(Laylat|First day of Ramadan)/, CN: /^Children/ };
/** The ones the package doesn't have. */
const MORE = { AE: { '9 Dhu al-Hijjah': { name: { en: 'Arafat Day' }, type: 'public' }, '12-03': { name: { en: 'National Day' }, type: 'public' } } };
/** Feasts that go by the moon, but have the same date every year in the package. A wrong date is worse than none. */
const FROZEN = { BD: /^(Buddha|Krishna|Durga)/, LK: /Poya|^Id-Ul|^Milad|^Mahasiv|^Deepavali/ };
/** Regions that the package gives to a country and most of the world doesn't. */
const NOT_ITS = { RU: /Crimea|Sevastopol/ };
/** And what to keep of a name with such a feast in it. */
const KEPT = { 'Labour Day and Vesak Full Moon Poya Day': 'Labour Day' };
/** Countries where some feasts with a date that moves are missing, and the first year they are. */
const GAPS = { BD: 0, FJ: 0, GY: 0, IN: 0, LK: 0, TH: 0, ID: 2028, MY: 2031, SG: 2031, SR: 2031, TT: 2031 };
/** Countries whose government says only each year which days round a holiday are off or worked. */
const LATE = ['CN', 'RU', 'VN'];
const COUNTRY = { BD: 'Bangladesh', CD: 'Congo (Democratic Republic)', CG: 'Congo (Republic)', CI: 'Côte d’Ivoire', CZ: 'Czechia', GM: 'Gambia', GQ: 'Equatorial Guinea', IT: 'Italy', MA: 'Morocco', MK: 'North Macedonia', ML: 'Mali', NE: 'Niger', SZ: 'Eswatini', TG: 'Togo', US: 'United States' };
/** English for the names that the package has only in the country's own language. */
const ENGLISH = Object.fromEntries(`Staatsfeiertag = National Holiday
King’s Birthday = King’s Birthday
Proclamation Day = Proclamation Day
Public Holiday = Public holiday
Election Day = Election Day
General Election Day = General Election Day
Dia do evangélico = Evangelical Day
Dia do Evangélico = Evangelical Day
Alusivo ao Dia Internacional da Mulher = International Women’s Day
Aniversário do estado = State Anniversary
Dia da Amazônia = Amazon Day
São João = St. John’s Day
São Pedro = St. Peter’s Day
Emancipação política = Political Emancipation Day
Morte de Zumbi dos Palmares = Zumbi dos Palmares Day
Elevação do Amazonas à categoria de província = Amazonas Province Day
Dia de São José = St. Joseph’s Day
Criação do Território Federal = Federal Territory Day
Independência da Bahia = Bahia Independence Day
Data magna do estado = State Day
Fundação de Brasília = Foundation of Brasília
Dia de Nossa Senhora da Penha = Our Lady of Penha
Fundação da Cidade de Goiás = Foundation of the City of Goiás
Lançamento da pedra fundamental de Goiânia = Foundation of Goiânia
Adesão do Maranhão à independência do Brasil = Maranhão Independence Day
Criação do estado = State Foundation Day
Adesão do Grão-Pará à independência do Brasil = Pará Independence Day
Homenagem à memória do ex-presidente João Pessoa = João Pessoa Memorial Day
Nossa Senhora das Neves = Our Lady of the Snows
Revolução Pernambucana de 1817 = Pernambuco Revolution Day
Dia do Piauí = Piauí Day
Emancipação política do estado do Paraná = Paraná Political Emancipation Day
Dia de São Jorge = St. George’s Day
Mártires de Cunhaú e Uruaçu = Martyrs of Cunhaú and Uruaçu
Proclamação da República Rio-Grandense = Gaucho Day
Dia de Santa Catarina = Santa Catarina Day
Dia de Santa Catarina de Alexandria = St. Catherine’s Day
Emancipação política de Sergipe = Sergipe Political Emancipation Day
Revolução Constitucionalista = Constitutionalist Revolution Day
Autonomia do Estado = State Autonomy Day
Nossa Senhora da Natividade = Our Lady of the Nativity
Hari Raya Puasa = End of Ramadan (Hari Raya Puasa)
Hari Raya Haji = Feast of the Sacrifice (Hari Raya Haji)
Fête de la commémoration de la conférence nationale souveraine = National Sovereign Conference Day
Journée nationale de la République = Republic Day
Bundesfeiertag = Swiss National Day
Fête nationale = Swiss National Day
Giorno festivo federale = Swiss National Day
Berchtoldstag = Berchtold’s Day
Saint-Berthold = Berchtold’s Day
2 Janvier = 2 January
Näfelser Fahrt = Näfels Procession
Mauritiustag = St. Maurice’s Day
Instauration de la République = Republic Day
Jeûne Genevois = Geneva Fast
Gesta Heroica de Juan Santamaría = Juan Santamaría Day
Fiesta Nacional de España = National Day of Spain
Día de la Constitución Española = Constitution Day
Día de Andalucía = Andalusia Day
Día de Aragón = Aragon Day
Día de Asturias = Asturias Day
Día de las Instituciones de Cantabria = Cantabria Institutions Day
La Bien Aparecida = Our Lady of Bien Aparecida
Nuestra Señora de África = Our Lady of Africa
Día de Ceuta = Ceuta Day
Fiesta de Castilla y León = Castile and León Day
Día de Castilla-La Mancha = Castile-La Mancha Day
San Juan = St. John’s Day
Dia de Cataluña = Catalonia Day
San Esteban = St. Stephen’s Day
Día de Extremadura = Extremadura Day
Día de las Letras Gallegas = Galician Literature Day
Día Nacional de Galicia = Galicia Day
Día de les Illes Balears = Balearic Islands Day
Día de la Región de Murcia = Murcia Day
Día de la Comunidad de Madrid = Madrid Day
Santiago Apóstol = St. James’s Day
Día de La Rioja = La Rioja Day
Día de la Comunitat Valenciana = Valencian Community Day
Pidjiguiti Day = Pidjiguiti Day
Día de las Américas = Day of the Americas
Nuestra Señora de los Reyes = Our Lady of the Kings
Nuestra Señora de la Peña = Our Lady of Peña
Nuestra Señora del Pino = Our Lady of the Pine
Nuestra Señora de Guadalupe = Our Lady of Guadalupe
Nuestra Señora de las Nieves = Our Lady of the Snows
Nuestra Señora de los Dolores = Our Lady of Sorrows
La Bajada de la Virgen del Socorro = Our Lady of Succour
Feiertagsbrücke = Bridge day
Mariä Geburt = Nativity of Mary
Jour de l’Afrique = Africa Day
Jour de l’an = New Year’s Day
Primer Grito de Independencia = First Call for Independence
Implantação da República = Republic Day
Restauração da Independência = Restoration of Independence
Cerimonia di investitura dei Capitani Reggenti = Investiture of the Captains Regent
Magal de Touba = Grand Magal of Touba
Celebración del Divino Salvador del Mundo = Feast of the Divine Saviour of the World
Fiestas Agostinas = August Festivals
عيد الثورة و الشباب = Revolution and Youth Day
عيد الإستقلال = Independence Day
عيد الشهداء = Martyrs’ Day
عيد الجمهورية = Republic Day
عيد المرأة = Women’s Day
عيد الجلاء = Evacuation Day
Natalicio de José Antonio Anzoátegui = Birthday of José Antonio Anzoátegui
Día de la Virgen del Socorro = Our Lady of Succour
Día de La Divina Pastora = Divina Pastora Day
Natalicio de Jacinto Lara = Birthday of Jacinto Lara
Día de Maturin = Maturín Day
Natalicio de Rafael Urdaneta = Birthday of Rafael Urdaneta
Día de la Virgen de la Chinita = Our Lady of Chiquinquirá
Mémoire du père de l’indépendance Rév. Dr. W.H. Lini = Father Lini Day
Fête des chefs coutumiers = Custom Chiefs Day
Journée Mondiale des Enfants = Children’s Day
Jour de l’Unité = Unity Day
Fête de Famille = Family Day`.split('\n').map((l) => l.split(' = ')));
/** Names that are long, doubled or misspelt. */
const BETTER = { 'Day of Remembrance of the Adyghe (Circassian) Victims of the Russian-Caucasian War': 'Circassian Day of Mourning', 'Holyday for Fetr Eeid': 'End of Ramadan (Eid al-Fitr)', 'Id el Fitr': 'End of Ramadan (Eid al-Fitr)' };

// ---------------------------------------------------------------- days

const DAY = 864e5;
const wall = (t, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }; };
export const nextDay = (day, n = 1) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const daysIn = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
/** The first and the last day of one holiday of the package, on the country's own clock: `end` is the moment after it.
 *  Nothing for one that starts at noon or later. A feast that starts at sunset has the day after as its first. */
export function daysOf(h, tz) {
  const feast = / [+-]\d{4}$/.test(h.date), from = h.date.slice(0, 10);
  if (!feast && wall(h.start, tz).hour >= 12) return null;
  const to = wall(+h.end - 1, tz).day;
  return { from, to: to < from ? from : to };
}
export const byMoon = (rule) => /Muharram|Safar|Rabi|Jumada|Rajab|Shaban|Ramadan|Shawwal|Dhu al/.test(rule);
const SUB = / \(substitute day\)$/;
/** One list for a place: each holiday once, days that follow each other under one name as one, and no day twice. */
export function tidy(list) {
  const out = [];
  for (const h of [...list].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : SUB.test(a.name) - SUB.test(b.name) || (a.to > b.to ? -1 : 1)))) {
    const same = out.find((o) => o.from === h.from && o.to === h.to);
    if (same) {
      // Two on one day: one line with both names, unless one is the other's day in its place, or the same with more words.
      const plain = h.name.replace(SUB, '');
      if (!same.name.toLowerCase().includes(plain.toLowerCase())) { const both = `${same.name} and ${h.name}`; if (both.length <= 80) same.name = both; }
      same.moon &&= h.moon;
      continue;
    }
    const before = out.find((o) => o.name === h.name && h.from <= nextDay(o.to) && h.from >= o.from);
    if (before) { if (h.to > before.to) before.to = h.to; continue; }
    out.push({ ...h });
  }
  // A day that is inside a longer one, and says nothing more, is left out.
  return out.filter((h) => !out.some((o) => o !== h && o.from <= h.from && o.to >= h.to && daysIn(o.from, o.to) > daysIn(h.from, h.to) && o.name.includes(h.name.replace(SUB, ''))));
}
/** The lists of a country and its regions, as one short file: each holiday with its dates, its days when more than one (l),
 *  `m` when it goes by the moon, and the regions that have it (r) unless everywhere does. “-” is the country without a region. */
export function packed(places) {
  const all = Object.keys(places), at = new Map();
  for (const p of all) for (const h of places[p]) {
    const key = [h.from, h.to, h.name, h.moon ? 1 : ''].join('|');
    at.set(key, { ...h, r: [...(at.get(key)?.r ?? []), p] });
  }
  const rows = new Map();
  for (const h of at.values()) {
    const l = daysIn(h.from, h.to), r = h.r.length === all.length ? null : h.r, key = JSON.stringify([h.name, l, !!h.moon, r]);
    const row = rows.get(key) ?? { n: h.name, ...(l > 1 ? { l } : {}), ...(h.moon ? { m: 1 } : {}), ...(r ? { r } : {}), d: [] };
    row.d.push(h.from); rows.set(key, row);
  }
  return [...rows.values()].map((r) => ({ ...r, d: r.d.sort() })).sort((a, b) => (a.d[0] < b.d[0] ? -1 : a.d[0] > b.d[0] ? 1 : a.n < b.n ? -1 : 1));
}

// ---------------------------------------------------------------- the files

const nice = (s) => s.replace(/['′]/g, '’').replace(/ \(substitutes\)$/, ' (substitute day)').replace(/ & /g, ' and ').replace(/\s*\/\s*/g, ' / ').replace(/Miʿraj/, 'Mi’raj').trim();
function make(Holidays, data, { first, years, out }) {
  const hd = new Holidays(), countries = hd.getCountries('en'), missing = new Set(), index = {}, none = [], files = {};
  // Every name that has no English, to be sure that none is forgotten.
  const foreign = new Set(), look = (o) => {
    for (const d of Object.values(o.days ?? {})) { if (!d || typeof d !== 'object') continue; const n = d.name ?? data.names[d._name]?.name; if (n && typeof n === 'object' && !n.en) for (const x of Object.values(n)) foreign.add(x); else if (typeof n === 'string') foreign.add(n); }
    for (const x of Object.values({ ...o.states, ...o.regions })) look(x);
  };
  for (const c of Object.values(data.holidays)) look(c);
  // Where a device's time zone is: what Unicode says, with the package's own names for places that nobody else has.
  const zones = {}, known = new Set(), codes = Object.keys(countries).sort();
  const A = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], real = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  // Countries without a file too, so that their zones are never taken for a neighbour's.
  for (const c of A.flatMap((a) => A.map((b) => a + b)).filter((c) => real.of(c) || codes.includes(c))) { const l = new Intl.Locale(`und-${c}`); zones[c] = [...(l.getTimeZones?.() ?? l.timeZones ?? [])]; zones[c].forEach((z) => known.add(z)); }
  for (const [c, z] of Object.entries({ UA: 'Europe/Kyiv', GL: 'America/Nuuk', VN: 'Asia/Ho_Chi_Minh', MM: 'Asia/Yangon' })) if (codes.includes(c) && !zones[c].includes(z)) { zones[c].push(z); known.add(z); }
  for (const c of codes) for (const z of [data.holidays[c], ...Object.values(data.holidays[c].states ?? {})].flatMap((o) => o.zones ?? [])) if (!known.has(z)) { known.add(z); zones[c].push(z); }
  const nameOf = (raw) => {
    const sub = SUB.test(raw), plain = raw.replace(SUB, ''), n = ENGLISH[nice(plain)] ?? (foreign.has(plain) ? void missing.add(nice(plain)) : null) ?? nice(plain);
    return (BETTER[n] ?? KEPT[n] ?? n) + (sub ? ' (substitute day)' : '');
  };
  const listFor = (c, region) => {
    const h = region ? new Holidays(c, region) : new Holidays(c), tz = h.getTimezones()[0], got = [];
    for (const [rule, o] of Object.entries(MORE[c] ?? {})) h.setHoliday(rule, o);
    // The year before and after too: a day in place of another can be in a different year.
    for (let y = first - 1; y <= first + years; y++) for (const x of h.getHolidays(y, 'en')) {
      if (x.type !== 'public' && !(x.type === 'bank' && BANK[c]?.test(nice(x.name)))) continue;
      const raw = nice(x.name);
      if (NOT_OFF[c]?.test(raw) || (FROZEN[c]?.test(raw) && !KEPT[raw])) continue;
      const days = daysOf(x, tz);
      if (days && days.from >= `${first}-01-01` && days.from <= `${first + years - 1}-12-31`) got.push({ ...days, name: nameOf(x.name), moon: byMoon(x.rule) });
    }
    return tidy(got);
  };
  for (const c of Object.keys(countries).sort()) {
    const states = Object.fromEntries(Object.entries(hd.getStates(c, 'en') ?? {}).filter(([, n]) => !NOT_ITS[c]?.test(n))), places = { '-': listFor(c) };
    for (const s of Object.keys(states)) places[s] = listFor(c, s);
    if (!Object.values(places).some((l) => l.length)) { none.push(countries[c]); continue; }
    // Regions are offered only where they change something.
    const differ = Object.keys(states).length > 1 && Object.keys(states).some((s) => JSON.stringify(places[s]) !== JSON.stringify(places['-']));
    index[c] = { n: nice(COUNTRY[c] ?? countries[c]), z: zones[c], ...(differ ? { r: Object.fromEntries(Object.entries(states).map(([k, n]) => [k, nice(n).replace(/^(Canton of |Hansestadt |Ciudad de |Comunidad de |Département et région d’outre-mer |Département )/, '')]).sort((a, b) => a[1].localeCompare(b[1], 'en'))) } : {}), ...(c in GAPS ? { gaps: Math.max(first, GAPS[c]) } : {}), ...(LATE.includes(c) ? { late: 1 } : {}) };
    files[c] = packed(differ ? places : { '-': places['-'] });
  }
  const long = Object.values(files).flat().filter((r) => r.n.length > 80); // no longer than a day without lessons may be (firestore.rules)
  if (long.length) throw new Error(`Too long:\n${long.map((r) => r.n).join('\n')}`);
  if (missing.size) throw new Error(`No English for:\n${[...missing].join('\n')}`);
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith('.json')) rmSync(join(out, f));
  let size = 0;
  const write = (name, text) => { writeFileSync(join(out, name), text + '\n'); size += Buffer.byteLength(text) + 1; };
  write('index.json', JSON.stringify({ from: first, to: first + years - 1, countries: index }));
  for (const [c, rows] of Object.entries(files)) write(`${c}.json`, `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`);
  console.log(`${Object.keys(files).length} countries, ${Object.values(index).filter((c) => c.r).length} with regions, ${first} to ${first + years - 1}: ${Math.round(size / 1024)} KB in ${out}${none.length ? `. No public holidays for ${none.join(', ')}` : ''}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, or) => { const i = process.argv.indexOf('--' + name); return i < 0 ? or : process.argv[i + 1]; };
  const need = createRequire(import.meta.url), folder = arg('package') && resolve(arg('package')), root = folder ?? resolve(need.resolve('date-holidays'), '../..');
  const Holidays = need(folder ?? 'date-holidays');
  make(Holidays.default ?? Holidays, JSON.parse(readFileSync(join(root, 'data/holidays.json'), 'utf8')), { first: Number(arg('from', new Date().getFullYear())), years: Number(arg('years', 6)), out: resolve(arg('out', fileURLToPath(new URL('../public/holidays', import.meta.url)))) });
}
