// AES as Office and PDF files use it, on the browser’s own Web Crypto: CBC without the padding Web Crypto always
// adds, and single blocks (ECB). Used by office.ts and pdfLock.ts.

export type Bytes = Uint8Array;
export const join = (...parts: ArrayLike<number>[]): Bytes => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
export const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
export const digest = async (name: string, data: Uint8Array): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest(name, data as Bytes));
export const same = (a: Uint8Array, b: Uint8Array) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

export async function aes(raw: Uint8Array) {
  const key = await crypto.subtle.importKey('raw', raw as Bytes, 'AES-CBC', false, ['encrypt', 'decrypt']), zero = new Uint8Array(16);
  const padded = async (data: Uint8Array, iv: Uint8Array) => new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: iv as Bytes }, key, data as Bytes));
  return {
    /** CBC with the usual padding (PKCS 7), as PDF writes text. */
    padded,
    /** CBC of whole blocks, nothing added. */
    cbc: async (data: Uint8Array, iv: Uint8Array): Promise<Bytes> => (await padded(data, iv)).slice(0, data.length),
    /** The way back. The missing padding is made up as one more block that opens to exactly that. */
    open: async (data: Uint8Array, iv: Uint8Array): Promise<Bytes> => {
      if (!data.length || data.length % 16) throw new Error('damaged file');
      const end = await padded(new Uint8Array(0), data.subarray(-16));
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: iv as Bytes }, key, join(data, end)));
    },
    block: async (data: Uint8Array): Promise<Bytes> => (await padded(data, zero)).slice(0, 16),
  };
}
