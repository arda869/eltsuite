import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { EMAILS, GROUPS } from '../../../functions/emails/catalogue.js';
import type { Template } from '../../../functions/emails/render.js';
import { ago, PageHead, Panel } from './ui';
import { OwnEmails } from '../../emails/OwnEmails';
import './emails.css';

type Saved = { published?: Template | null; draft?: Template | null; publishedAt?: number };

/** Every email we send. Each opens in its editor (src/emails/EmailEditor.tsx). */
export function Emails() {
  const [saved, setSaved] = useState<Record<string, Saved> | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => onSnapshot(collection(db, 'emailTemplates'), (s) => setSaved(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Saved]))), () => setFailed(true)), []);
  return (
    <div className="hq-page em-mails">
      <PageHead title="Emails" lede="Your own emails to teachers, and every email ELT Suite sends by itself. Open one to change its words, pictures and buttons. People get your version when you publish it." />
      {failed && <p className="error" role="alert">We couldn’t see which emails have changed. Check your connection and open the page again.</p>}
      <OwnEmails />
      {GROUPS.map((g) => (
        <Panel key={g.k} title={g.label}>
          <ul>{EMAILS.filter((e) => e.group === g.k).map((e) => {
            const s = saved?.[e.key];
            return (
              <li key={e.key}><Link to={`/admin/email/${e.key}`}>
                <span><b>{e.name}</b><span>{e.about}</span></span>
                {s?.draft ? <em className="is-draft">Changes not published</em> : s?.published ? <em>Your version, {ago(s.publishedAt)}</em> : saved && <em className="is-first">Original</em>}
              </Link></li>
            );
          })}</ul>
        </Panel>
      ))}
    </div>
  );
}
