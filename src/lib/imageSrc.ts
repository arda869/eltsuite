import { useEffect, useState } from 'react';
import { isActivityPicture, resolveActivityPicture } from '../communicative/privatePictures';
import { audioUrl as mediaUrl } from './media';

// Pictures: a web address, or "media:<id>" for a picture uploaded to the class.
export function useImageSrc(classId: string, src: string) {
  const [url, setUrl] = useState(src.startsWith('media:') || isActivityPicture(src) ? '' : src);
  useEffect(() => {
    if (!src.startsWith('media:') && !isActivityPicture(src)) {
      setUrl(src);
      return;
    }
    // A learner's class can be briefly unavailable while a proxy view restores on reload.
    // Wait for it before resolving a class-owned picture, rather than constructing an
    // invalid Firestore path and taking down the whole lesson.
    setUrl('');
    if (!classId) return;
    let active = true;
    (isActivityPicture(src)?resolveActivityPicture(classId,src):mediaUrl(classId, src.slice(6))).then((value) => {
      if (active) setUrl(value);
    }).catch(() => {
      if (active) setUrl('');
    });
    return () => { active = false; };
  }, [classId, src]);
  return url;
}
