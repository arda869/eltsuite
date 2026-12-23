import type { JSONContent } from '@tiptap/react';
import { carryMedia } from './fullcopy';
import { loadAnyFile } from './fileStore';
import { saveSound } from './archive';
import { saveImage } from './media';
import { preparePicture } from './picturePrepare';
import { filePdfInfo, loadPdf, openPdf, pageSizes, saveClassPdf } from '../pdf/pdfData';
import { resolveSuiteScriptReference, type SuiteScriptDestination } from './suiteScriptReferences';
import { suiteScriptRawAssetPath } from './suiteScriptAssetScan';
import { suiteScriptSafeMeta } from './suiteScriptMeta';

export type SuiteScriptResolution = { content: JSONContent[]; warnings: string[] };

const unavailable = (type: string, inline: boolean): JSONContent => inline
  ? { type: 'text', text: `[${type} unavailable — choose a file]` }
  : { type: 'paragraph', content: [{ type: 'text', text: `[${type} unavailable — choose a file]` }] };
// Generic/native element commands may contain nested media. Fail closed instead
// of accepting an unverified URL, class media ID or private document key.

// Resolve all typed IDs on the server before inserting anything. An inaccessible
// item never leaks its name, URL or old ID into learner-visible content.
export async function resolveSuiteScriptContent(content: JSONContent[], destination: SuiteScriptDestination): Promise<SuiteScriptResolution> {
  const warnings: string[] = [];
  async function visit(node: JSONContent, path: string): Promise<JSONContent> {
    const id = node.attrs?.suiteRef;
    const withChildren = async (base: JSONContent): Promise<JSONContent> => !node.content?.length ? base : {
      ...base,
      content: await Promise.all(node.content.map((child, index) => visit(child, `${path}.${index + 1}`))),
    };
    if (typeof id === 'string' && (node.type === 'textBox' || node.type === 'textBoxPart')) {
      // A reading text with a photo: the text always comes through. Its photo comes with it only when the
      // reference is checked for this class; if not, the text arrives without it and the teacher is told.
      const { suiteRef: _ref, src: typed, ...rest } = node.attrs ?? {};
      const raw = suiteScriptRawAssetPath({ ...node, attrs: rest });
      if (raw || typed) {
        warnings.push(`${path}: ${raw ?? 'attrs.src'} contains a file or media value that needs a verified SuiteScript reference. Choose that item from My Files.`);
        return unavailable('Item', false);
      }
      try {
        if (destination.mode === 'private' || destination.mode === 'resourceHub') throw new Error('destination audience unknown');
        const ref = await resolveSuiteScriptReference(id, destination.mode === 'class' ? { ...destination, mediaCopy: true } : destination);
        let media = '';
        if (ref.kind === 'sharedDoc') {
          if (destination.mode !== 'class' || ref.itemType !== 'file' || !/^image\/(png|jpeg|webp|gif)$/.test(ref.mime ?? '')) throw new Error('unsupported image');
          const file = await loadAnyFile(ref.sourceId);
          if (file.type !== ref.mime) throw new Error('file type changed');
          media = await saveImage(destination.classId, await preparePicture(file));
        } else {
          if (ref.kind !== 'archive' || ref.itemType !== 'image') throw new Error('wrong type');
          const source = ref.home;
          if (!source?.classId || !source.mediaId) throw new Error('missing media');
          const destClass = destination.mode === 'class' ? destination.classId : source.classId;
          media = (ref.copies?.[destClass] ?? (source.classId === destClass ? source.mediaId : '')) || (await carryMedia(source.classId, destClass, [{ media: source.mediaId }]))[source.mediaId];
        }
        if (!media) throw new Error('missing media');
        return withChildren({ ...node, attrs: { ...rest, src: `media:${media}`, suiteRef: id } });
      } catch {
        warnings.push(`${path}: The photo in this text is unavailable here. Add it again from My Files.`);
        return withChildren({ ...node, attrs: { ...rest, src: '' } });
      }
    }
    if (typeof id === 'string') {
      const type = node.type === 'picture' ? 'Image' : node.type === 'pdfBlock' ? 'PDF' : node.type === 'collab' ? 'Shared document' : node.attrs?.kind === 'video' ? 'Video' : 'Audio';
      const inline = node.type === 'picture' || node.type === 'inlineMedia';
      try {
        const nested = suiteScriptRawAssetPath(node, true);
        if (nested) throw new Error(`unchecked nested asset at ${nested}`);
        if (destination.mode === 'private' || destination.mode === 'resourceHub') throw new Error('destination audience unknown');
        const mediaCopy = ['picture', 'pdfBlock', 'media', 'inlineMedia'].includes(node.type ?? '') && destination.mode === 'class';
        const ref = await resolveSuiteScriptReference(id, mediaCopy ? { ...destination, mediaCopy: true } : destination);
        const meta = suiteScriptSafeMeta(node);
        if (node.type === 'collab') {
          if (ref.kind !== 'sharedDoc' || ref.itemType !== 'doc' || !ref.docKey) throw new Error('wrong type');
          const modes = ref.classRole === 'edit' ? ['edit', 'suggest', 'comment'] : ref.classRole === 'suggest' ? ['suggest', 'comment'] : ref.classRole === 'comment' ? ['comment'] : ['view'];
          return withChildren({ type: 'collab', attrs: { ...meta, id: crypto.randomUUID(), docKey: ref.docKey, kind: 'doc', scope: 'class', modes, fileDoc: ref.sourceId } });
        }
        if (node.type === 'pdfBlock') {
          if (destination.mode !== 'class' || ref.kind !== 'sharedDoc'
            || !(ref.itemType === 'pdf' || (ref.itemType === 'file' && ref.mime === 'application/pdf'))) throw new Error('wrong type');
          const [bytes, info] = ref.itemType === 'pdf'
            ? await Promise.all([loadPdf(`file:${ref.sourceId}`), filePdfInfo(ref.sourceId)])
            : [new Uint8Array(await (await loadAnyFile(ref.sourceId)).arrayBuffer()), null];
          const pages = info?.pages?.length ? info.pages : await pageSizes(await openPdf(bytes));
          if (!pages.length) throw new Error('empty PDF');
          const media = await saveClassPdf(destination.classId, bytes, pages, 'PDF from Files');
          return withChildren({ type: 'pdfBlock', attrs: { ...meta, src: `media:${media}`, suiteRef: id, pages, first: 0, inLesson: true } });
        }
        if (node.type === 'picture' && ref.kind === 'sharedDoc') {
          if (destination.mode !== 'class' || ref.itemType !== 'file'
            || !/^image\/(png|jpeg|webp|gif)$/.test(ref.mime ?? '')) throw new Error('unsupported image');
          const file = await loadAnyFile(ref.sourceId);
          if (file.type !== ref.mime) throw new Error('file type changed');
          const media = await saveImage(destination.classId, await preparePicture(file));
          return withChildren({ type: 'picture', attrs: { ...meta, src: `media:${media}`, suiteRef: id } });
        }
        if (['media', 'inlineMedia'].includes(node.type ?? '') && ref.kind === 'sharedDoc') {
          const video = node.attrs?.kind === 'video';
          if (destination.mode !== 'class' || ref.itemType !== 'file'
            || !(/^(video\/(mp4|webm))$/.test(ref.mime ?? '') === video)
            || !/^(audio\/(mpeg|mp4|wav|x-wav|ogg)|video\/(mp4|webm))$/.test(ref.mime ?? '')) throw new Error('unsupported file');
          const file = await loadAnyFile(ref.sourceId);
          if (file.type !== ref.mime) throw new Error('file type changed');
          const title = video ? 'Video from Files' : 'Recording from Files';
          const copy = await saveSound(destination.classId, file, { title, video });
          return withChildren({ type: node.type, attrs: { ...meta, media: copy.mediaId, suiteRef: id, archiveId: '', kind: video ? 'video' : 'audio', title, scriptMode: 'none', plays: 0, space: destination.classId } });
        }
        if (ref.kind !== 'archive' || ref.itemType !== (node.type === 'picture' ? 'image' : node.attrs?.kind)) throw new Error('wrong type');
        const source = ref.home;
        if (!source?.classId || !source.mediaId) throw new Error('missing media');
        const destClass = destination.mode === 'class' ? destination.classId : source.classId;
        const same = ref.copies?.[destClass] ?? (source.classId === destClass ? source.mediaId : '');
        const media = same || (await carryMedia(source.classId, destClass, [{ media: source.mediaId }]))[source.mediaId];
        if (!media) throw new Error('missing media');
        if (node.type === 'picture') return withChildren({ type: 'picture', attrs: { ...meta, src: `media:${media}`, suiteRef: id } });
        return withChildren({ type: node.type, attrs: { ...meta, media, suiteRef: id, archiveId: ref.sourceId, kind: ref.itemType, title: meta.title ?? '', scriptMode: meta.scriptMode ?? 'none', plays: meta.plays ?? 0, space: destClass } });
      } catch {
        warnings.push(destination.mode === 'resourceHub'
          ? `${path}: This private ${type.toLowerCase()} cannot be published in Resource Hub. Upload an asset that teachers can access.`
          : `${path}: ${type} unavailable here. Reselect the exact item from My Files.`);
        return unavailable(type, inline);
      }
    }
    // A new shared document is a blank native element, not a reference to an
    // existing class document. Give it a new key here instead of trusting the
    // key typed into a starter. Existing documents require a checked suiteRef.
    if (node.type === 'collab' && !node.attrs?.fileDoc) {
      const remaining: JSONContent = { ...node, attrs: { ...node.attrs, docKey: '' } };
      if (!suiteScriptRawAssetPath(remaining)) return { ...node, attrs: { ...node.attrs, id: crypto.randomUUID(), docKey: crypto.randomUUID() } };
    }
    const rawPath = suiteScriptRawAssetPath(node);
    if (rawPath) {
      warnings.push(`${path}: ${rawPath} contains a file or media value that needs a verified SuiteScript reference. Choose that item from My Files.`);
      return unavailable('Item', node.type === 'inlineMedia' || node.type === 'picture');
    }
    if (!node.content?.length) return node;
    const children = await Promise.all(node.content.map((child, index) => visit(child, `${path}.${index + 1}`)));
    return { ...node, content: children };
  }
  const resolved = await Promise.all(content.map((node, index) => visit(node, `Block ${index + 1}`)));
  return { content: resolved, warnings };
}
