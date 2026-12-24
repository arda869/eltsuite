// How wide text is in the fonts a slide uses. The computer that shows the slides has its own fonts, not
// ours, so the slides name fonts PowerPoint has on Windows and Mac, and the text is laid out by their widths.
// Two characters (base 36) for each letter, in thousandths of the letter size; “--” is a letter the font
// does not have, which is written in Arial.

export type Face = 'georgia' | 'calibri' | 'arial';
/** The name PowerPoint knows each font by. */
export const FACE_NAME: Record<Face, string> = { georgia: 'Georgia', calibri: 'Calibri', arial: 'Arial' };

const CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\u00a0¡¢£¤¥¦§¨©ª«¬\u00ad®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿĀāĂăĄąĆćĈĉĊċČčĎďĐđĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĦħĨĩĪīĬĭĮįİıĲĳĴĵĶķĸĹĺĻļĽľĿŀŁłŃńŅņŇňŉŊŋŌōŎŏŐőŒœŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŦŧŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽžſƏȘșȚțẞ–—‘’‚“”„•…′″‹›€™−≤≥≠≈→←↑↓↗↘✓✗★☆■□●○ɐɑɒɓɔɕɖɗɘəɚɛɜɝɞɟɠɡɢɣɤɥɦɧɨɩɪɫɬɭɮɯɰɱɲɳɴɵɶɷɸɹɺɻɼɽɾɿʀʁʂʃʄʅʆʇʈʉʊʋʌʍʎʏʐʑʒʓʔʕʖʗʘʙʚʛʜʝʞʟʠʡʢʣʤʥʦʧʨʩʪʫʬʭʮʯˈˌːˑ‿θβχ';
const WIDTHS: Record<Face, [regular: string, bold: string]> = {
  georgia: [
    '6p97bghvgympjq5zafafd4hv7iae7id1h2byfjfcfpeofqdygkfq8o8ohvhvhvdbptini6hukti5gnk5mnaueejagsprlbkogykojiflh7l0ijr4jqh3gqafd1afhvhvdwe0fkcmfydf91e5g68584ew7yohgfezfvfkbec09lfzdtkhe1doccbyafbyhv6p97ffhafvh3afdwdwq6dwg5hv--q6hvbnhvdwdwdwg3dw7r6udwdwg5t6t6t6dbininininininqzhui5i5i5i5auauauauktlbkokokokokohvkol0l0l0l0h3h2f8e0e0e0e0e0e0khcmdfdfdfdf85858585esgfezezezezezhvezfzfzfzfzdofjdoine0ine0ine0hucmhucmhucmhucmktihktfyi5dfi5dfi5dfi5dfi5dfk5e5k5e5k5e5k5e5mng6mng6au85au85au85au85au85p7g9ee84jaewf4gs7ygs7ygs9yihbogs7ylbgflbgflbgf--kig3koezkoezkoezrqmojibejibejibeflc0flc0flc0flc0h79lh79lh79ll0fzl0fzl0fzl0fzl0fzl0fzr4khh3doh3gqccgqccgqcc8bk5flc0h79lj4hvnt6b6b6bbebebeaxmf8xedbjbjhuq6hv------------hdhd--------------------------fkcm--kti5--df--cr------------------fz----85------------ok----gf----ez--------------------------dd----------fzfw--dt----------e9--dede----ko----------------------------------------------8585------------',
    '72age6jjhtofm77hcfcfdejj94aj94d4jhdmhehdi1gni0feisi0a7a7jjjjjjf8qvl2l1jvn6k1inmfpdcegjmpj2sfnbmsjhmsm5i1j0n5l6vamhkcj5cfd4cfjjjjdwgkhyeriffwaxg1iw9u9mhk9ks8j6hoiai0ege9b1itfrnzgcfmeldwasdwjj72aggtj6jjkcasfndwq6fcgyjj--q6jjbojjfcfcdwimf99e7mfcfcgytrtrtrf8l2l2l2l2l2l2tqjvk1k1k1k1cecececen6nbmsmsmsmsmsjjmsn5n5n5n5kcjoiagkgkgkgkgkgknterfwfwfwfw9u9u9u9uhqj6hohohohohojjhoititititfmhxfml2gkl2gkl2gkjverjverjverjvern6jtn6ifk1fwk1fwk1fwk1fwk1fwmfg1mfg1mfg1mfg1pdiwpdiwce9uce9uce9uce9uce9usxjggj9mmphkhvj29kj29kj2azkiewj29knbj6nbj6nbj6--n9ixmshomshomshoulq2m5egm5egm5egi1e9i1e9i1e9i1e9j0b1j0b1j0b1n5itn5itn5itn5itn5itn5itvanzkcfmkcj5elj5elj5el9tmfi1e9j0b1mtjjps7h7h7hefefefc6q68xetb0b0jvqbjj------------hdhd--------------------------hyer--n6kl--fw--f1------------------it----9u------------sd----j6----ho--------------------------e9----------itht--fr----------f5--ejej----ms----------------------------------------------85aj------------',
  ],
  calibri: [
    '6a92b5due3jviy658f8fdudu6y8i70aqe3e3e3e3e3e3e3e3e3e37g7gdududucvoug3f4eth3dkcrhjhb708vegbonrhyieedipf3crdjhufroqefdjd08jaq8jdudu83dbelbreldu8hd3el6d6ncn6dm7elenelel9pav9belckjvc1claz8qcs8qdu6a92due3due3duduaxn6b6e8du--e3ay9fdu9c9a84faga708j6ubqe8hoinircvg3g3g3g3g3g3l7etdkdkdkdk70707070hdhyieieieieieduighuhuhuhudjedendbdbdbdbdbdblhbrdudududu6d6d6d6delelenenenenenduepelelelelclelclg3dbg3dbg3dbetbretbretbretbrh3fshdfcdkdudkdudkdudkdudkduhjd3hjd3hjd3hjd3hbeli8et706d706d706d706d706dfvd18v6negcncnbo6dbo6dbr7cf6aeby6whyelhyelhyelg3hgelieenieenieeno3nmf39pf39pf39pcravcravcravcravdj9bdj9mdj9ihuelhuelhuelhuelhuelhueloqjvdjcldjd0azd0azd0az6rhvcravdj9bfldup56y6y6ybmbmbmduj6--b49f9fe3jldududududup5p5p5p5oioi----------gsgsfadbelelelbrcjelelduduhqbrbremep7uelelf0ckd9elelel7u7m6da3ac6dfpm6m6m7elelf1enjsjci39p9p9p9p9p8v8vchchav6n7u6n8t9b9bg4fif2ckjvclbjazdaczcycfcfcfbrhgdbepfcev8tcnarelcfcfmcnqonh7d3j1l0g9fbdodoeley82827q7q--eserbu',
    '6a92c6due3k9jl6h8o8odudu768i7fbye3e3e3e3e3e3e3e3e3e37o7odududucvoyguflephidkcrhphj7f97f7broaibisesj2fnd5dri5gfp6fbegda91by91dudu8cdqexbmexdz8sd6ex6u73dc6umlexeyexex9vb39nexd5kpcrd6b19kd79kdu6a92due3due3dudubjn6bkezdu--e3au9idu9e9c8dfngm7g8f70c3eziaj7jicvguguguguguguljepdkdkdkdk7f7f7f7fhribisisisisisduixi5i5i5i5egesffdqdqdqdqdqdqljbmdzdzdzdz6u6u6u6uexexeyeyeyeyeyduf4exexexexd6exd6gudqgudqgudqepbmepbmepbmepbmhiglhrftdkdzdkdzdkdzdkdzdkdzhpd6hpd6hpd6hpd6hjexiaf77f6u7f6u7f6u7f6u7f6ugmdx9773f7dcdcbr6ubr6uby8ifmbqc17cibexibexibexhahtexiseyiseyiseyoanffn9vfn9vfn9vd5b3d5b3d5b3d5b3dr9ndra3dr9ui5exi5exi5exi5exi5exi5exp6kpegd6egdab1dab1dab176iad5b3dr9nfxdup5767676c3c3c3dujr--bc9k9ke3k0dududududup5p5p5p5nbnb----------gsgsfadqexexexbrc9exf7dzdzhvbvbvezen84f6ewewdbdgexexex8e7y6uayb670g7mlmlmlexexfbewjzjnjf9v9v9w9v9v9494dldlb36p7w6p949n9ngag8esd5kpd6cvb6dbcqcsc6c6c6bmhzdrenf1f596dcb8f7c6c6naoapjhudzjjm6h7gheldof5f682827q7q--f5f5cj',
  ],
  arial: [
    '7q7q9vfgfgopij5b9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg7q7qg8g8g8fgs7ijijk2k2ijgzlmk27qdwijfgn5k2lmijlmk2ijgzk2ijq8ijijgz7q7q7qd1fg99fgfgdwfgfg7qfgfg6666dw66n5fgfgfgfg99dw7qfgdwk2dwdwdw9a789ag87q99fgfgfgfg78fg99khaafgg899khfcb4f9999999g0ex999999a5fgn6n6n6gzijijijijijijrsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopdwfgfgfgfg7q7q7q7qfgfgfgfgfgfgfgf9gzfgfgfgfgdwfgdwijfgijfgijfgk2dwk2dwk2dwk2dwk2h3k2fgijfgijfgijfgijfgijfglmfglmfglmfglmfgk2fgk2fg7q7q7q7q7q7q7q667q7qkfccdw66ijdwdwfg66fg66fg84fg9afg66k2fgk2fgk2fggsk3fglmfglmfglmfgrsq8k299k299k299ijdwijdwijdwijdwgz7qgzafgz7qk2fgk2fgk2fgk2fgk2fgk2fgq8k2ijdwijgzdwgzdwgzdw66kwijdwgz7qjjfgrs6666669999999qrs589u9999fgrsg8f9f9f9f9rsrsdwdw------------gsgsgsgsfgfgfgfgdwdwfgfgfgfgkjcqcqhje37qfgfgfjdxh5fgfgfg66669w938g66fwn5n5n5fgfgfdfglzlpfa99999999999999f2f2dw6678669p7q7qfgfsf7dwk2dwegdwf1f5f5dwdwdwdwlmere3fjfcb1dwb8fgdwdwqsp6rxjsbxjzl8idhkdhenj3j399997q7q--fgfzel',
    '7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg87q99fgfgfgfg7sfg99khaafgg899khfcb4f9999999g0fg999999a5fgn6n6n6gzk2k2k2k2k2k2rsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopfgfgfgfgfg7q7q7q7qgzgzgzgzgzgzgzf9gzgzgzgzgzfggzfgk2fgk2fgk2fgk2fgk2fgk2fgk2fgk2jzk2gzijfgijfgijfgijfgijfglmgzlmgzlmgzlmgzk2gzk2gz7q7q7q7q7q7q7q7q7q7qltfgfg7qk2fgfggz7qgz7qgzapgzdbgz7qk2gzk2gzk2gzjok3gzlmgzlmgzlmgzrsq8k2atk2atk2atijfgijfgijfgijfggz99gzdbgz99k2gzk2gzk2gzk2gzk2gzk2gzq8lmijfgijgzdwgzdwgzdw7qk6ijfggz99jvfgrs7q7q7qdwdwdw9qrs6odb9999fgrsg8f9f9f9f9rsrsdwdw------------gsgsgsgsfggzgzgzfgfggzgzfgfglqdtdtj7fr99gzgzgafggpgzgzgz7q7qb9989w7qgsopopopgzgzh3gzn5nhkuatatatatatatatg7g7fg999999f09999gzh9g6fglmfgfvdwiwememfgfgfgfglmh3frgagscqfgckgzfgfgsnq6xmmleumwo5lkj8eufnk9k999999999--f1gyg0',
  ],
};

const at = new Map([...CHARS].map((c, i) => [c, i]));
const read = (face: Face, bold: boolean, i: number) => {
  const two = WIDTHS[face][bold ? 1 : 0].substr(i * 2, 2);
  return two === '--' ? -1 : parseInt(two, 36);
};

/** Whether the font itself has this letter. */
export const hasGlyph = (face: Face, ch: string) => { const i = at.get(ch); return i === undefined || read(face, false, i) >= 0; };

/** The width of some text, in inches, at a size in points. */
export function widthOf(text: string, face: Face, size: number, bold = false): number {
  let sum = 0;
  for (const ch of text) {
    // A combining mark sits on the letter before it.
    if (/\p{M}/u.test(ch)) continue;
    const i = at.get(ch);
    let w = i === undefined ? -1 : read(face, bold, i);
    if (w < 0 && i !== undefined) w = read('arial', bold, i);
    // A letter we have no width for: a full square for Chinese, Japanese, Korean and symbols, else a wide letter.
    if (w < 0) w = (ch.codePointAt(0) ?? 0) > 0x2e80 || (ch.codePointAt(0) ?? 0) > 0x2190 ? 1000 : 640;
    sum += w;
  }
  return (sum / 1000) * (size / 72);
}
