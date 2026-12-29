import './size-button.css';

/** On a phone, over a PDF's pages: closer, or back. The same as two taps on the page. */
export function SizeButton({ larger, onClick }: { larger: boolean; onClick: () => void }) {
  return (
    <button type="button" className="pdf-size-b" aria-label={larger ? 'Make the page smaller' : 'Make the page larger'} onClick={onClick}>
      <span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d={larger ? 'M15.5 15.5 20.5 20.5M7.5 10.5h6' : 'M15.5 15.5 20.5 20.5M7.5 10.5h6M10.5 7.5v6'} /></svg></span>
    </button>
  );
}
