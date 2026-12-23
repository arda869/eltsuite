import { aes, digest, join, random, same, type Bytes } from './aes';
import { isCompound, readCompound, writeCompound } from './cfb';

// A password on a Word file, the way Word itself does it (ECMA-376 “agile encryption”: AES-256, SHA-512, the
// password hashed 100,000 times). It all happens in the browser; the password is never kept or sent anywhere.
// Opening also reads the older “standard” kind (Word 2007).

export class WrongPassword extends Error {}
/** Locked in a way we can’t open (an old .doc, or one protected by an organisation’s own service). */
export class CannotOpen extends Error {}

const SPIN = 100000, SEG = 4096;
const u32 = (n: number) => new Uint8Array(new Uint32Array([n]).buffer);
const utf16 = (s: string) => { const out = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { out[i * 2] = s.charCodeAt(i) & 255; out[i * 2 + 1] = s.charCodeAt(i) >> 8; } return out; };
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)), un64 = (s: string | null | undefined): Bytes => Uint8Array.from(atob(s ?? ''), (c) => c.charCodeAt(0));
const fit = (b: Uint8Array, n: number): Bytes => { const out = new Uint8Array(n).fill(0x36); out.set(b.subarray(0, n)); return out; };
const whole = (b: Uint8Array) => (b.length % 16 ? join(b, new Uint8Array(16 - (b.length % 16))) : (b as Bytes));
const BLOCK = { input: [0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], value: [0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e], key: [0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], hmacKey: [0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6], hmacValue: [0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33] };

async function spin(hash: string, salt: Uint8Array, password: string, times: number): Promise<Bytes> {
  let h = await digest(hash, join(salt, utf16(password)));
  const buf = new Uint8Array(4 + h.length), n = new DataView(buf.buffer);
  for (let i = 0; i < times; i++) { n.setUint32(0, i, true); buf.set(h, 4); h = new Uint8Array(await crypto.subtle.digest(hash, buf)); }
  return h;
}
async function segments(data: Uint8Array, hash: string, salt: Uint8Array, size: number, work: (part: Uint8Array, iv: Bytes) => Promise<Bytes>): Promise<Bytes> {
  const n = Math.ceil(data.length / size), out = new Uint8Array(Math.ceil(data.length / 16) * 16);
  for (let i = 0; i < n; i += 64) await Promise.all(Array.from({ length: Math.min(64, n - i) }, async (_, k) => {
    const at = (i + k) * size;
    out.set(await work(data.subarray(at, at + size), fit(await digest(hash, join(salt, u32(i + k))), 16)), at);
  }));
  return out;
}

// ------------------------------------------------------------------ closing
const lp = (s: string) => { const t = utf16(s), pad = (4 - (t.length % 4)) % 4; return join(u32(t.length), t, new Uint8Array(pad)); };
const versions = join(u32(1), u32(1), u32(1));
const spaces = () => {
  const entry = join(u32(1), u32(0), lp('EncryptedPackage'), lp('StrongEncryptionDataSpace')), id = '{FF9A3F03-56EF-4613-BDD5-5A41C1D07246}';
  return {
    Version: join(lp('Microsoft.Container.DataSpaces'), versions),
    DataSpaceMap: join(u32(8), u32(1), u32(entry.length + 4), entry),
    DataSpaceInfo: { StrongEncryptionDataSpace: join(u32(8), u32(1), lp('StrongEncryptionTransform')) },
    TransformInfo: { StrongEncryptionTransform: { '\x06Primary': join(u32(8 + 4 + id.length * 2), u32(1), lp(id), lp('Microsoft.Container.EncryptionTransform'), versions, u32(0), u32(0), u32(0), u32(4)) } },
  };
};
/** A Word file (.docx) that asks for `password` before it opens. */
export async function lockWord(docx: Uint8Array, password: string): Promise<Blob> {
  if (!password) throw new Error('no password');
  const keySalt = random(16), passSalt = random(16), secret = random(32), H = 'SHA-512';
  const hash = await spin(H, passSalt, password, SPIN), withBlock = async (b: number[]) => aes(fit(await digest(H, join(hash, b)), 32));
  const input = random(16), checked = await digest(H, input), pack = await aes(secret);
  const [encInput, encValue, encKey] = await Promise.all([
    withBlock(BLOCK.input).then((k) => k.cbc(input, passSalt)), withBlock(BLOCK.value).then((k) => k.cbc(whole(checked), passSalt)), withBlock(BLOCK.key).then((k) => k.cbc(secret, passSalt)),
  ]);
  const size = new Uint8Array(8); new DataView(size.buffer).setUint32(0, docx.length, true);
  const packed = join(size, await segments(docx, H, keySalt, SEG, (p, iv) => pack.cbc(whole(p), iv)));
  // A seal over the whole package, so a changed file is noticed.
  const macKey = random(64), mac = new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', macKey, { name: 'HMAC', hash: H }, false, ['sign']), packed));
  const seal = async (data: Uint8Array, b: number[]) => pack.cbc(data, fit(await digest(H, join(keySalt, b)), 16));
  const look = (salt: Uint8Array) => `saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512" saltValue="${b64(salt)}"`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate"><keyData ${look(keySalt)}/><dataIntegrity encryptedHmacKey="${b64(await seal(macKey, BLOCK.hmacKey))}" encryptedHmacValue="${b64(await seal(mac, BLOCK.hmacValue))}"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${SPIN}" ${look(passSalt)} encryptedVerifierHashInput="${b64(encInput)}" encryptedVerifierHashValue="${b64(encValue)}" encryptedKeyValue="${b64(encKey)}"/></keyEncryptor></keyEncryptors></encryption>`;
  const info = join([4, 0, 4, 0], u32(0x40), new TextEncoder().encode(xml));
  return new Blob([writeCompound({ '\x06DataSpaces': spaces(), EncryptionInfo: info, EncryptedPackage: packed }) as Bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ------------------------------------------------------------------ opening
const HASHES: Record<string, string> = { SHA1: 'SHA-1', 'SHA-1': 'SHA-1', SHA256: 'SHA-256', SHA384: 'SHA-384', SHA512: 'SHA-512' };
/** Whether a file is a Word file with a password (and not, say, an old .doc). */
export function isLocked(b: Uint8Array): boolean {
  if (!isCompound(b)) return false;
  try { const f = readCompound(b); return f.has('EncryptedPackage') && f.has('EncryptionInfo'); } catch { return false; }
}
/** The .docx inside a Word file with a password. Throws WrongPassword, or CannotOpen. */
export async function openWord(b: Uint8Array, password: string): Promise<Blob> {
  const files = readCompound(b), info = files.get('EncryptionInfo'), pack = files.get('EncryptedPackage');
  if (!info || !pack || pack.length < 24) throw new CannotOpen('not a locked Word file');
  const v = new DataView(info.buffer, info.byteOffset, info.byteLength), major = v.getUint16(0, true), minor = v.getUint16(2, true);
  const size = new DataView(pack.buffer, pack.byteOffset, 8).getUint32(0, true), body = pack.subarray(8, 8 + Math.floor((pack.length - 8) / 16) * 16);
  if (size > body.length) throw new CannotOpen('damaged file');
  const done = (out: Uint8Array) => new Blob([out.slice(0, size)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  if (major === 4 && minor === 4) {
    const text = new TextDecoder().decode(info.subarray(8)).replace(/\0+$/, '');
    if (/<!(DOCTYPE|ENTITY)/i.test(text)) throw new CannotOpen('damaged file');
    const doc = new DOMParser().parseFromString(text, 'application/xml'), data = doc.getElementsByTagName('keyData')[0], key = doc.getElementsByTagNameNS('http://schemas.microsoft.com/office/2006/keyEncryptor/password', 'encryptedKey')[0], sealed = doc.getElementsByTagName('dataIntegrity')[0];
    const how = (e: Element) => ({ hash: HASHES[e.getAttribute('hashAlgorithm') ?? ''], bits: Number(e.getAttribute('keyBits')), salt: un64(e.getAttribute('saltValue')), size: Number(e.getAttribute('hashSize')), ok: e.getAttribute('cipherAlgorithm') === 'AES' && e.getAttribute('cipherChaining') === 'ChainingModeCBC' && Number(e.getAttribute('blockSize')) === 16 });
    if (!data || !key) throw new CannotOpen('no password');
    const d = how(data), k = how(key), times = Number(key.getAttribute('spinCount'));
    if (!d.ok || !k.ok || !d.hash || !k.hash || ![128, 192, 256].includes(d.bits) || ![128, 192, 256].includes(k.bits) || !(times >= 0 && times <= 2_000_000)) throw new CannotOpen('unknown lock');
    const hash = await spin(k.hash, k.salt, password, times), read = async (name: string, b: number[]) => (await aes(fit(await digest(k.hash, join(hash, b)), k.bits / 8))).open(un64(key.getAttribute(name)), fit(k.salt, 16));
    const input = (await read('encryptedVerifierHashInput', BLOCK.input)).slice(0, k.salt.length), want = (await read('encryptedVerifierHashValue', BLOCK.value)).slice(0, k.size);
    if (!same(await digest(k.hash, input), want)) throw new WrongPassword('wrong password');
    const secret = (await read('encryptedKeyValue', BLOCK.key)).slice(0, d.bits / 8), cipher = await aes(secret);
    if (sealed) {
      const part = async (name: string, b: number[]) => (await cipher.open(un64(sealed.getAttribute(name)), fit(await digest(d.hash, join(d.salt, b)), 16))).slice(0, d.size);
      const mac = await crypto.subtle.importKey('raw', await part('encryptedHmacKey', BLOCK.hmacKey), { name: 'HMAC', hash: d.hash }, false, ['sign']);
      if (!same(new Uint8Array(await crypto.subtle.sign('HMAC', mac, pack as Bytes)), await part('encryptedHmacValue', BLOCK.hmacValue))) throw new CannotOpen('damaged file');
    }
    return done(await segments(body, d.hash, d.salt, SEG, (p, iv) => cipher.open(p, iv)));
  }
  if (minor === 2 && [2, 3, 4].includes(major)) {
    // Word 2007: AES in single blocks, the password hashed 50,000 times with SHA-1.
    const head = v.getUint32(8, true), alg = v.getUint32(20, true), bits = v.getUint32(28, true), at = 12 + head;
    if (![0x660e, 0x660f, 0x6610].includes(alg) || ![128, 192, 256].includes(bits)) throw new CannotOpen('unknown lock');
    const salt = info.slice(at + 4, at + 20), last = await digest('SHA-1', join(await spin('SHA-1', salt, password, 50000), u32(0)));
    const x = async (fill: number) => { const p = new Uint8Array(64).fill(fill); last.forEach((n, i) => { p[i] ^= n; }); return digest('SHA-1', p); };
    const cipher = await aes(join(await x(0x36), await x(0x5c)).slice(0, bits / 8));
    // One block at a time is CBC with the block before taken off again.
    const ecb = async (c: Uint8Array) => { const p = await cipher.open(c, new Uint8Array(16)); for (let i = 16; i < p.length; i++) p[i] ^= c[i - 16]; return p; };
    if (!same(await digest('SHA-1', await ecb(info.slice(at + 20, at + 36))), (await ecb(info.slice(at + 40, at + 72))).slice(0, 20))) throw new WrongPassword('wrong password');
    return done(await ecb(body));
  }
  throw new CannotOpen('unknown lock');
}
