import './paperInstrLine.css';

// A task has one instruction. A task or sub-task that still has a paper instruction saved from before
// shows it here, under its instruction, because it is what prints. One button takes it away, and then
// the instruction above prints. There is no way to add one. Shown only when there is one (`text` is its
// words, '' when it has none to show); leave out `onSame` where the lesson can't be changed.
export function PaperInstrLine({ text, onSame, sub = false }: { text: string; onSame?: () => void; sub?: boolean }) {
  return (
    <div className={'paper-instr' + (sub ? ' paper-instr--sub' : '')} contentEditable={false}>
      <span className="paper-instr__text"><span className="paper-instr__k">On paper:</span> {text || 'a different instruction, with no words to show here'}</span>
      {onSame && <button type="button" className="paper-instr__same" onClick={onSame}>Use the same on paper</button>}
    </div>
  );
}
