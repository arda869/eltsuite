import { useEffect, useState } from 'react';
import { drawCode } from '../lib/drawCode';

/** The survey's link as a QR code: to show on the board, or to put on a poster. */
export function LinkCode({ url, title }: { url: string; title: string }) {
  const [svg, setSvg] = useState(''), [wrong, setWrong] = useState(false);
  useEffect(() => { let on = true; setSvg(''); void drawCode(url).then((c) => on && setSvg(c.svg), () => {}); return () => void (on = false); }, [url]);
  const save = async () => { setWrong(false); try { const { png } = await drawCode(url), a = document.createElement('a'); a.href = png; a.download = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Survey'}, QR code.png`; a.click(); } catch { setWrong(true); } };
  return (
    <div className="svsh-code">
      <span role="img" aria-label="QR code for this survey" dangerouslySetInnerHTML={{ __html: svg }} />
      <p>People can scan this code with a phone. {wrong && <span role="alert">We couldn’t save the picture. Try again.</span>}</p>
      <button type="button" className="btn small-btn" onClick={() => void save()}>Save the picture</button>
    </div>
  );
}
