// Glyph names in PDF fonts ("eacute", "quoteright", "uni0259") as the letters they stand for, and
// the standard encodings of simple fonts.
const NAMES: Record<string, string> = {};
const put = (s: string) => s.trim().split(/\s+/).forEach((p) => { const k = p.lastIndexOf('='); NAMES[p.slice(0, k)] = p.slice(k + 1); });
put(`exclam=! quotedbl=" numbersign=# dollar=$ percent=% ampersand=& quotesingle=' parenleft=( parenright=) asterisk=* plus=+ comma=, hyphen=- period=. slash=/ zero=0 one=1 two=2 three=3 four=4 five=5 six=6 seven=7 eight=8 nine=9 colon=: semicolon=; less=< greater=> question=? at=@ bracketleft=[ backslash=\\ bracketright=] asciicircum=^ underscore=_ grave=\` braceleft={ bar=| braceright=} asciitilde=~ quoteleft=‘ quoteright=’ quotedblleft=“ quotedblright=” quotesinglbase=‚ quotedblbase=„ guillemotleft=« guillemotright=» guilsinglleft=‹ guilsinglright=› endash=– emdash=— bullet=• ellipsis=… dagger=† daggerdbl=‡ periodcentered=· middot=· paragraph=¶ section=§ perthousand=‰ trademark=™ registered=® copyright=© degree=° exclamdown=¡ questiondown=¿ cent=¢ sterling=£ yen=¥ Euro=€ florin=ƒ currency=¤ brokenbar=¦ logicalnot=¬ plusminus=± multiply=× divide=÷ minus=− mu=µ onequarter=¼ onehalf=½ threequarters=¾ onesuperior=¹ twosuperior=² threesuperior=³ ordfeminine=ª ordmasculine=º AE=Æ ae=æ OE=Œ oe=œ Oslash=Ø oslash=ø Lslash=Ł lslash=ł Eth=Ð eth=ð Thorn=Þ thorn=þ germandbls=ß dotlessi=ı Dcroat=Đ dcroat=đ fraction=⁄ fi=fi fl=fl ff=ff ffi=ffi ffl=ffl acute=´ circumflex=ˆ tilde=˜ macron=¯ breve=˘ dotaccent=˙ dieresis=¨ ring=˚ cedilla=¸ hungarumlaut=˝ ogonek=˛ caron=ˇ schwa=ə esh=ʃ ezh=ʒ eng=ŋ theta=θ arrowright=→ arrowleft=← checkmark=✓ filledbox=■ triangle=△ lozenge=◊ notequal=≠ lessequal=≤ greaterequal=≥`);
const ACCENT: Record<string, string> = { grave: '\u0300', acute: '\u0301', circumflex: '\u0302', tilde: '\u0303', macron: '\u0304', breve: '\u0306', dotaccent: '\u0307', dieresis: '\u0308', ring: '\u030a', hungarumlaut: '\u030b', caron: '\u030c', cedilla: '\u0327', commaaccent: '\u0327', ogonek: '\u0328' };
export function nameToUnicode(name: string): string {
  if (name === 'space' || name === 'nbspace' || name === 'nonbreakingspace') return ' ';
  if (name === 'softhyphen' || name === 'sfthyphen') return '-';
  if (NAMES[name]) return NAMES[name];
  const n = name.split('.')[0];
  if (!n || n === 'notdef') return '';
  if (NAMES[n]) return NAMES[n];
  if (/^[A-Za-z]$/.test(n)) return n;
  const uni = /^uni((?:[0-9A-F]{4})+)$/.exec(n) ?? /^u([0-9A-F]{4,6})$/.exec(n);
  if (uni) return n.startsWith('uni') ? uni[1].match(/.{4}/g)!.map((h) => String.fromCharCode(parseInt(h, 16))).join('') : String.fromCodePoint(Math.min(0x10ffff, parseInt(uni[1], 16)));
  if (n.includes('_')) { const parts = n.split('_').map(nameToUnicode); return parts.every(Boolean) ? parts.join('') : ''; }
  const m = /^([A-Za-z])([a-z]+)$/.exec(n);
  if (m && ACCENT[m[2]]) return (m[1] + ACCENT[m[2]]).normalize('NFC');
  return '';
}

// The standard encodings: code → letter. Windows and Mac come from the browser's own tables.
const decodeAll = (label: string) => { const d = new TextDecoder(label); return Array.from({ length: 256 }, (_, c) => (c < 32 ? '' : d.decode(Uint8Array.of(c)))); };
let win: string[] | null = null, mac: string[] | null = null, std: string[] | null = null;
export function baseEncoding(name: string): string[] {
  if (name === 'MacRomanEncoding') return (mac ??= decodeAll('macintosh'));
  if (name === 'StandardEncoding') {
    if (!std) {
      std = Array.from({ length: 256 }, (_, c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : ''));
      std[39] = '’'; std[96] = '‘';
      const hi = '161=¡ 162=¢ 163=£ 164=⁄ 165=¥ 166=ƒ 167=§ 168=¤ 169=\' 170=“ 171=« 172=‹ 173=› 174=fi 175=fl 177=– 178=† 179=‡ 180=· 182=¶ 183=• 184=‚ 185=„ 186=” 187=» 188=… 189=‰ 191=¿ 208=— 225=Æ 227=ª 232=Ł 233=Ø 234=Œ 235=º 241=æ 245=ı 248=ł 249=ø 250=œ 251=ß';
      hi.split(' ').forEach((p) => { const [c, v] = [p.slice(0, 3), p.slice(4)]; std![Number(c)] = v; });
    }
    return std;
  }
  if (!win) { win = decodeAll('windows-1252'); win[160] = ' '; win[173] = '-'; win[127] = '•'; }
  return win;
}
