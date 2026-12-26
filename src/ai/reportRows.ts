type Saved = { reportsJson?: string; reportsZip?: { toUint8Array(): Uint8Array } };

/** What a saved report says about each learner, as JSON. A large one is kept packed (functions/learning/reports.js). */
export async function reportJson(saved: Saved): Promise<string> {
  if (!saved.reportsZip) return saved.reportsJson || '[]';
  const open = new Blob([saved.reportsZip.toUint8Array() as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(open).text();
}
