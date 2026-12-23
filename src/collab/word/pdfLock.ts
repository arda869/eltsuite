import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFStream, PDFString, type PDFObject } from 'pdf-lib';
import { aes, digest, join, random, type Bytes } from './aes';

// A password on a PDF: AES-256, the kind PDF 2.0 defines (revision 6), which today’s PDF readers open. Every word
// and picture in the file is encrypted with a key only the password gives back. Done in the browser; the password
// is never kept or sent anywhere.

// The password’s hash (ISO 32000-2, 7.6.4.3.4): rounds of AES and SHA, each choosing the next.
async function hash(password: Uint8Array, salt: Uint8Array, user: Uint8Array = new Uint8Array()): Promise<Bytes> {
  let k = await digest('SHA-256', join(password, salt, user));
  for (let i = 0, last = 0; i < 64 || last > i - 32; i++) {
    const one = join(password, k, user), many = new Uint8Array(one.length * 64);
    for (let n = 0; n < 64; n++) many.set(one, n * one.length);
    const e = await (await aes(k.slice(0, 16))).cbc(many, k.slice(16, 32));
    const pick = e.slice(0, 16).reduce((s, b) => s + b, 0) % 3;
    k = await digest(['SHA-256', 'SHA-384', 'SHA-512'][pick], e);
    last = e[e.length - 1];
  }
  return k.slice(0, 32);
}
const hexOf = (b: Uint8Array) => PDFHexString.of(Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''));

export async function lockPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password) throw new Error('no password');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false }), ctx = doc.context;
  const pass = new TextEncoder().encode(password.normalize('NFKC')).slice(0, 127), key = random(32), body = await aes(key), zero = new Uint8Array(16);
  // The document’s key, locked by the password. We make up the owner’s: nobody needs it.
  const owner = random(32), [uv, uk, ov, ok] = Array.from({ length: 4 }, () => random(8));
  const U = join(await hash(pass, uv), uv, uk), UE = await (await aes(await hash(pass, uk))).cbc(key, zero);
  const O = join(await hash(owner, ov, U), ov, ok), OE = await (await aes(await hash(owner, ok, U))).cbc(key, zero);
  const P = -4; // whoever has the password can read, print and copy
  const perms = new Uint8Array(16); new DataView(perms.buffer).setInt32(0, P, true);
  perms.set([255, 255, 255, 255, 0x54, 0x61, 0x64, 0x62], 4); perms.set(random(4), 12); // “T”: the words about the file are encrypted too
  const Perms = await body.block(perms);

  const lock = async (data: Uint8Array) => { const iv = random(16); return join(iv, await body.padded(data, iv)); };
  const walk = async (o: PDFObject | undefined): Promise<PDFObject | undefined> => {
    if (o instanceof PDFString || o instanceof PDFHexString) return hexOf(await lock(o.asBytes()));
    if (o instanceof PDFArray) { for (let i = 0; i < o.size(); i++) { const x = await walk(o.get(i)); if (x) o.set(i, x); } return undefined; }
    if (o instanceof PDFDict) { for (const [k, v] of o.entries()) { const x = await walk(v); if (x) o.set(k, x); } return undefined; }
    return undefined;
  };
  for (const [ref, o] of ctx.enumerateIndirectObjects()) {
    if (o instanceof PDFStream) {
      await walk(o.dict);
      const data = await lock(o instanceof PDFRawStream ? o.contents : o.getContents());
      o.dict.set(PDFName.of('Length'), PDFNumber.of(data.length));
      ctx.assign(ref, PDFRawStream.of(o.dict, data));
    } else { const x = await walk(o); if (x) ctx.assign(ref, x); }
  }
  const filter = ctx.obj({ StdCF: { CFM: 'AESV3', AuthEvent: 'DocOpen', Length: 32 } });
  const how = ctx.obj({ Filter: 'Standard', V: 5, R: 6, Length: 256, P, StmF: 'StdCF', StrF: 'StdCF', EncryptMetadata: true }) as PDFDict;
  how.set(PDFName.of('CF'), filter);
  for (const [k, v] of Object.entries({ U, UE, O, OE, Perms })) how.set(PDFName.of(k), hexOf(v));
  ctx.trailerInfo.Encrypt = ctx.register(how);
  if (!ctx.trailerInfo.ID) { const id = hexOf(random(16)); ctx.trailerInfo.ID = ctx.obj([id, id]); }
  return ctx.largestObjectNumber ? (await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false })) : bytes;
}
