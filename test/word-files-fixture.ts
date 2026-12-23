// A Word document with one of everything a Collab document should keep, written as Word writes it. Used by
// test/word-files-check.ts and test/word-files-ui.mjs.
import { strToU8, zipSync } from 'fflate';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const t = (s: string) => `<w:t xml:space="preserve">${s}</w:t>`;
const r = (s: string, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${t(s)}</w:r>`;
const p = (inner: string, pr = '') => `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${inner}</w:p>`;
const style = (s: string) => `<w:pStyle w:val="${s}"/>`;
const li = (s: string, num: number, lvl = 0) => p(r(s), `${style('ListParagraph')}<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${num}"/></w:numPr>`);
const field = (code: string, shown: string, pr = '') => `${['<w:fldChar w:fldCharType="begin"/>', `<w:instrText xml:space="preserve"> ${code} </w:instrText>`, '<w:fldChar w:fldCharType="separate"/>', t(shown), '<w:fldChar w:fldCharType="end"/>'].map((x) => `<w:r><w:rPr>${pr}</w:rPr>${x}</w:r>`).join('')}`;
const cell = (s: string, pr = '', para = '') => `<w:tc><w:tcPr><w:tcW w:w="3009" w:type="dxa"/>${pr}</w:tcPr>${p(r(s), para)}</w:tc>`;
// A real picture: a small PNG, drawn on a canvas.
async function png() {
  const c = document.createElement('canvas'); c.width = 120; c.height = 80;
  const x = c.getContext('2d')!; x.fillStyle = '#2f6f5e'; x.fillRect(0, 0, 120, 80); x.fillStyle = '#fff'; x.fillRect(20, 20, 30, 40);
  return new Uint8Array(await (await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'))).arrayBuffer());
}
const drawing = (rid: string, w: number, h: number) => `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w * 9525}" cy="${h * 9525}"/><wp:docPr id="1" name="Picture 1" descr="A green door"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="p.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w * 9525}" cy="${h * 9525}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const box = (inner: string) => `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:inline><wp:extent cx="3000000" cy="900000"/><wp:docPr id="9" name="Text Box 1"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr/><wps:txbx><w:txbxContent>${inner}</w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></mc:Choice><mc:Fallback><w:pict><w:txbxContent>${inner}</w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;

export async function richWordFile(): Promise<Blob> {
  const styles = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="Verdana" w:hAnsi="Verdana"/><w:sz w:val="52"/><w:color w:val="1F4E79"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="C00000"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Base"><w:name w:val="Base text"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="0070C0"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Child"><w:name w:val="Child text"/><w:basedOn w:val="Base"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Key"><w:name w:val="Key word"/><w:rPr><w:highlight w:val="yellow"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Grid4"><w:name w:val="Grid Table 4 Accent 1"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblStyleRowBandSize w:val="1"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="9CC2E5"/><w:left w:val="single" w:sz="4" w:color="9CC2E5"/><w:bottom w:val="single" w:sz="4" w:color="9CC2E5"/><w:right w:val="single" w:sz="4" w:color="9CC2E5"/><w:insideH w:val="single" w:sz="4" w:color="9CC2E5"/><w:insideV w:val="single" w:sz="4" w:color="9CC2E5"/></w:tblBorders></w:tblPr><w:tblStylePr w:type="firstRow"><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:tcPr><w:shd w:val="clear" w:fill="5B9BD5"/></w:tcPr></w:tblStylePr><w:tblStylePr w:type="band1Horz"><w:tcPr><w:shd w:val="clear" w:fill="DEEAF6"/></w:tcPr></w:tblStylePr></w:style></w:styles>`;
  const lvl = (i: number, fmt: string, text: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
  const numbering = `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0">${lvl(0, 'decimal', '%1.')}${lvl(1, 'lowerLetter', '%2)')}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvl(0, 'bullet', '•')}${lvl(1, 'bullet', 'o')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num></w:numbering>`;
  const table = `<w:tbl><w:tblPr><w:tblStyle w:val="Grid4"/><w:tblW w:w="9026" w:type="dxa"/><w:tblLook w:val="0420" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="2008"/><w:gridCol w:w="4010"/><w:gridCol w:w="3008"/></w:tblGrid>
<w:tr><w:trPr><w:tblHeader/></w:trPr>${cell('Day')}${cell('Task')}${cell('Who')}</w:tr>
<w:tr>${cell('Monday')}<w:tc><w:tcPr><w:tcW w:w="7018" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/></w:tcPr>${p(r('Everyone reads'))}</w:tc></w:tr>
<w:tr><w:trPr><w:trHeight w:val="900"/></w:trPr>${cell('Tuesday', '<w:vMerge w:val="restart"/>')}${cell('Speak', '<w:shd w:val="clear" w:fill="FFE699"/>')}${cell('Ana', '', '<w:jc w:val="right"/>')}</w:tr>
<w:tr>${cell('', '<w:vMerge/>')}${cell('Write')}${cell('Ben')}</w:tr></w:tbl>`;
  const body = [
    p(r('A walk to the market'), style('Title')),
    p(r('Before you read'), style('Heading1')),
    p(`${r('Look at the ')}${r('picture', '<w:b/>')}${r(' and the ')}${r('key words', '<w:rStyle w:val="Key"/>')}${r(' in ')}${r('red ink', '<w:color w:val="FF0000"/>')}${r(', ')}${r('big letters', '<w:sz w:val="36"/><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>')}${r('.')}`),
    p(r('A paragraph set in, with space above and none below.'), '<w:spacing w:before="240" w:after="0" w:line="480" w:lineRule="auto"/><w:ind w:left="720" w:right="360" w:firstLine="360"/>'),
    p(r('Blue, bold and centred by its style.'), style('Child')),
    p(`${r('A fact')}<w:r><w:footnoteReference w:id="2"/></w:r>${r(' and an aside')}<w:r><w:endnoteReference w:id="2"/></w:r>${r('.')}`),
    p(`<w:commentRangeStart w:id="0"/><w:commentRangeStart w:id="1"/>${r('Is this the right word')}<w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r><w:commentRangeEnd w:id="1"/><w:r><w:commentReference w:id="1"/></w:r>${r(' for B1 learners?')}`),
    p(`${r('We ')}<w:del w:id="5" w:author="Marta Silva" w:date="2026-11-02T09:00:00Z"><w:r><w:delText xml:space="preserve">goed</w:delText></w:r></w:del><w:ins w:id="6" w:author="Marta Silva" w:date="2026-11-02T09:00:00Z">${r('went')}</w:ins>${r(' to the market.')}`),
    li('First thing', 1), li('A detail', 1, 1), li('Second thing', 1),
    p(r('Words between the lists.')),
    li('Third thing goes on', 1), li('Fifth in a new list', 3), li('A bullet', 2), li('A bullet inside', 2, 1),
    p(r('Read this aloud.'), style('Quote')),
    p(`${r('See ')}<w:hyperlink r:id="rId20">${r('the guide', '<w:color w:val="0563C1"/><w:u w:val="single"/>')}</w:hyperlink>${r(' or a bad link: ')}<w:hyperlink r:id="rId21">${r('no script')}</w:hyperlink>${r('.')}`),
    p(`${r('Name')}<w:r><w:tab/></w:r>${r('Class')}`, '<w:tabs><w:tab w:val="left" w:pos="4536"/></w:tabs>'),
    table,
    p(drawing('rId10', 240, 160)),
    p(box(p(r('Words in a box')))),
    p(r('New page here'), '<w:pageBreakBefore/>'),
    p('', `<w:sectPr><w:headerReference w:type="default" r:id="rId11"/><w:headerReference w:type="first" r:id="rId12"/><w:footerReference w:type="default" r:id="rId13"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1701" w:bottom="1418" w:left="1985" w:header="567" w:footer="680" w:gutter="0"/><w:pgNumType w:fmt="lowerRoman" w:start="3"/><w:titlePg/></w:sectPr>`),
    p(r('Two columns now')), p(r('More in the second part')),
    `<w:sectPr><w:headerReference w:type="default" r:id="rId14"/><w:type w:val="nextPage"/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1134" w:right="1701" w:bottom="1418" w:left="1985" w:header="567" w:footer="680" w:gutter="0"/><w:cols w:num="2" w:space="708"/></w:sectPr>`,
  ].join('');
  const rel = (id: string, type: string, target: string, ext = false) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"${ext ? ' TargetMode="External"' : ''}/>`;
  const RELS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  const notes = (tag: string, text: string) => `${HEAD}<w:${tag}s ${NS}><w:${tag} w:type="separator" w:id="0">${p('<w:r><w:separator/></w:r>')}</w:${tag}><w:${tag} w:id="2">${p(`<w:r><w:${tag}Ref/></w:r>${r(' ' + text)}`)}</w:${tag}></w:${tag}s>`;
  const comment = (id: number, who: string, date: string, text: string, para: string) => `<w:comment w:id="${id}" w:author="${who}" w:date="${date}" w:initials="X"><w:p w14:paraId="${para}">${r(text)}</w:p></w:comment>`;
  const part = (tag: string, inner: string) => `${HEAD}<w:${tag} ${NS}>${inner}</w:${tag}>`;
  const over = (name: string, type: string) => `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${over('document', 'document.main')}${over('styles', 'styles')}${over('numbering', 'numbering')}${over('footnotes', 'footnotes')}${over('endnotes', 'endnotes')}${over('comments', 'comments')}${over('commentsExtended', 'commentsExtended')}${over('header1', 'header')}${over('header2', 'header')}${over('header3', 'header')}${over('footer1', 'footer')}</Types>`),
    '_rels/.rels': strToU8(`${HEAD}<Relationships ${RELS}>${rel('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`),
    'word/document.xml': strToU8(`${HEAD}<w:document ${NS} mc:Ignorable="w14"><w:body>${body}</w:body></w:document>`),
    'word/_rels/document.xml.rels': strToU8(`${HEAD}<Relationships ${RELS}>${rel('rId1', 'styles', 'styles.xml')}${rel('rId2', 'numbering', 'numbering.xml')}${rel('rId3', 'footnotes', 'footnotes.xml')}${rel('rId4', 'endnotes', 'endnotes.xml')}${rel('rId5', 'comments', 'comments.xml')}<Relationship Id="rId6" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/>${rel('rId10', 'image', 'media/image1.png')}${rel('rId11', 'header', 'header1.xml')}${rel('rId12', 'header', 'header2.xml')}${rel('rId13', 'footer', 'footer1.xml')}${rel('rId14', 'header', 'header3.xml')}${rel('rId20', 'hyperlink', 'https://example.com/guide?a=1&amp;b=2', true)}${rel('rId21', 'hyperlink', 'javascript:alert(1)', true)}</Relationships>`),
    'word/styles.xml': strToU8(styles), 'word/numbering.xml': strToU8(numbering),
    'word/footnotes.xml': strToU8(notes('footnote', 'From the city guide.')), 'word/endnotes.xml': strToU8(notes('endnote', 'Asides come last.')),
    'word/comments.xml': strToU8(`${HEAD}<w:comments ${NS}>${comment(0, 'Marta Silva', '2026-11-01T10:00:00Z', 'Is it too hard?', '0A000001')}${comment(1, 'Tom Reed', '2026-11-01T11:30:00Z', 'I think it is fine.', '0A000002')}</w:comments>`),
    'word/commentsExtended.xml': strToU8(`${HEAD}<w15:commentsEx ${NS}><w15:commentEx w15:paraId="0A000001" w15:done="0"/><w15:commentEx w15:paraId="0A000002" w15:paraIdParent="0A000001" w15:done="0"/></w15:commentsEx>`),
    'word/header1.xml': strToU8(part('hdr', p(`${r('City English', '<w:b/>')}<w:r><w:tab/></w:r><w:r><w:tab/></w:r>${r('Unit 4')}`, '<w:tabs><w:tab w:val="center" w:pos="4513"/><w:tab w:val="right" w:pos="9026"/></w:tabs>'))),
    'word/header2.xml': strToU8(part('hdr', p(r('First page only'), '<w:jc w:val="center"/>'))),
    'word/header3.xml': strToU8(part('hdr', p(r('Part two')))),
    'word/footer1.xml': strToU8(part('ftr', p(`${r('Page ')}${field('PAGE', '3', '<w:b/>')}${r(' of ')}${field('NUMPAGES', '9')}`, '<w:jc w:val="right"/>'))),
    'word/media/image1.png': await png(),
  };
  return new Blob([zipSync(files) as Uint8Array]);
}
/** One file changed in a Word file: for the checks on files that aren’t what they seem. */
export const bare = (documentXml: string) => new Blob([zipSync({ 'word/document.xml': strToU8(documentXml) }) as Uint8Array]);
