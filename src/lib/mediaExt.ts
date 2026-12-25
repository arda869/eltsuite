// The ending a sound or video is downloaded with, from what it is: the wrong one doesn't open.
export const mediaExt = (type = '', video = false) => (/webm/.test(type) ? 'webm' : /quicktime/.test(type) ? 'mov' : /ogg/.test(type) ? 'ogg' : video || /^video\//.test(type) ? 'mp4' : /mp4|m4a|aac/.test(type) ? 'm4a' : /wav/.test(type) ? 'wav' : 'mp3');
