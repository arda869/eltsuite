import type { JSONContent } from '@tiptap/react';
import { Fragment, type ReactNode } from 'react';
import { useImageSrc } from '../editor/PackNode';
import { PhonView } from '../editor/Phonemes';

function InlinePicture({ node, classId }: { node: JSONContent; classId: string }) {
  const src = useImageSrc(classId, String(node.attrs?.src ?? ''));
  return src ? <img className="ca-pic" src={src} alt={String(node.attrs?.alt ?? '')} /> : null;
}

// The editor preview keeps inline media alive too; Teach live supplies the complete task renderer.
export function InlineActivityContent({ content, classId }: { content: JSONContent[]; classId: string }) {
  const render = (node: JSONContent, key: string): ReactNode => {
    const children = node.content?.map((n, i) => render(n, `${key}.${i}`));
    switch (node.type) {
      case 'text': {
        let text: ReactNode = node.text ?? '';
        for (const mark of node.marks ?? []) { if (mark.type === 'bold') text = <strong>{text}</strong>; if (mark.type === 'italic') text = <em>{text}</em>; }
        return <Fragment key={key}>{text}</Fragment>;
      }
      case 'hardBreak': return <br key={key} />;
      case 'picture': case 'image': return <InlinePicture key={key} node={node} classId={classId} />;
      case 'phonCard': case 'phonChart': return <PhonView key={key} type={node.type} a={node.attrs ?? {}} />;
      case 'ipa': return <span key={key} className="ipa">/{String(node.attrs?.text ?? '').replace(/^\/|\/$/g, '')}/</span>;
      case 'sym': return <span key={key}>{String(node.attrs?.text ?? '')}</span>;
      case 'paragraph': return <div key={key} className="ca-inline-paragraph">{children}</div>;
      case 'bulletList': return <ul key={key}>{children}</ul>;
      case 'orderedList': return <ol key={key}>{children}</ol>;
      case 'listItem': return <li key={key}>{children}</li>;
      default: return <Fragment key={key}>{children}</Fragment>;
    }
  };
  return <>{content.map((node, n) => render(node, String(n)))}</>;
}
