import { useEffect, useState } from 'react';
import type { Load } from './AnswerInput';

/** A picture in a survey, from wherever this page may read it. */
export function SurveyPicture({ src, alt, load }: { src: string; alt: string; load: Load }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let on = true;
    setUrl('');
    if (src.startsWith('media:')) void load(src.slice(6)).then((u) => on && setUrl(u), () => {});
    return () => void (on = false);
  }, [src, load]);
  return <span className="svq-pic">{url && <img src={url} alt={alt} />}</span>;
}
