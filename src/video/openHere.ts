// A video file chosen in the Recording editor, on its way to video mode: the next new video starts with it.
let waiting: File | null = null;
export const openInVideo = (file: File) => { waiting = file; };
export const waitingFile = () => waiting;
export const fileTaken = () => { waiting = null; };
