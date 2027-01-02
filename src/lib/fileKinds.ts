// What kind a file is, by its type and name. Nothing here needs the database, so anything can ask.
export type FileKind = 'documents' | 'pictures' | 'sound' | 'video' | 'any';
export const FILE_KINDS: { k: FileKind; label: string; about: string; accept: string; test: (f: { name: string; type: string }) => boolean }[] = [
  { k: 'documents', label: 'Documents', about: 'PDF, Word, PowerPoint, Excel, Pages, Keynote, text', accept: '.pdf,.doc,.docx,.ppt,.pptx,.pps,.ppsx,.xls,.xlsx,.csv,.odt,.odp,.ods,.rtf,.txt,.md,.pages,.key,.numbers', test: (f) => /\.(pdf|docx?|pptx?|ppsx?|xlsx?|csv|od[tps]|rtf|txt|md|pages|key|numbers)$/i.test(f.name) },
  { k: 'pictures', label: 'Pictures', about: 'Photos and images, including iPhone photos', accept: 'image/*,.heic,.heif', test: (f) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|gif|webp|svg)$/i.test(f.name) },
  { k: 'sound', label: 'Sound', about: 'Recordings and sound files', accept: 'audio/*,.m4a,.mp3,.wav,.ogg,.aac', test: (f) => f.type.startsWith('audio/') || /\.(m4a|mp3|wav|ogg|aac|opus)$/i.test(f.name) },
  { k: 'video', label: 'Video', about: 'Short video clips', accept: 'video/*,.mov,.mp4,.webm', test: (f) => f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(f.name) },
  { k: 'any', label: 'Any file', about: 'Anything except programs', accept: '', test: () => true },
];
export const kindOf = (f: { name: string; type: string }): 'pdf' | 'doc' | 'slides' | 'sheet' | 'picture' | 'sound' | 'video' | 'file' =>
  /pdf/.test(f.type) || /\.pdf$/i.test(f.name) ? 'pdf' : /\.(pptx?|ppsx?|key|odp)$/i.test(f.name) ? 'slides' : /\.(xlsx?|csv|numbers|ods)$/i.test(f.name) ? 'sheet' : /\.(docx?|pages|odt|rtf|txt|md)$/i.test(f.name) ? 'doc' : f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name) ? 'picture' : f.type.startsWith('audio/') ? 'sound' : f.type.startsWith('video/') ? 'video' : 'file';
