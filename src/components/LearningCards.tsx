import { type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { nextInClass, takeOffMyPage, type LearningClass } from '../lib/learning';
import { learningPath } from '../lib/learningTab';
import { theme } from '../lib/themes';
import { openMenu, openMenuAt } from './ContextMenu';
import { CoverArt } from './Covers';
import { UiIcon } from './UiIcon';

/** The classes where this teacher is a learner: the same cards as the ones they teach, with a label, and nothing a
 *  teacher does on them. */
export function LearningCards({ classes }: { classes: LearningClass[] }) {
  const navigate = useNavigate();
  const menu = (c: LearningClass) => [
    { label: 'Open', icon: 'fullscreen', onClick: () => navigate(learningPath(c.id)) },
    { label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(learningPath(c.id), '_blank', 'noopener') },
    'sep' as const,
    { label: 'Take off my page', icon: 'close', onClick: () => void takeOffMyPage(c) },
  ];
  return (
    <div className="ch-grid">
      {classes.map((c) => {
        const t = theme(c.themeColor), next = nextInClass(c);
        return (
          <article key={c.id} data-hold="" onContextMenu={(e: MouseEvent) => openMenu(e, menu(c))} className="ch-card is-learning" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text } as CSSProperties}>
            {/* A cover the class's teacher uploaded is kept in the class, so the drawn one stands in for it here. */}
            <CoverArt cover={c.cover?.startsWith('media:') ? null : c.cover} classId={c.id} />
            <span className="ch-learner">You’re a learner</span>
            <button type="button" className="ch-card-more" aria-label={`More for ${c.name}`} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, menu(c))}><UiIcon name="more" size={18} /></button>
            <div className="ch-card-text">
              <h2><Link to={learningPath(c.id)}>{c.name}</Link>{c.level && c.level !== c.name && <span>{c.level}</span>}</h2>
              {c.teacherName && <p>{c.teacherName} teaches you</p>}
              <p className="ch-card-next">{next.when && <b>{next.when}</b>} {next.what}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
