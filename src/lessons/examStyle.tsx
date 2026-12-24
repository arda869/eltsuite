// Exam Prep on screen: the line that dresses a task like a part of an exam paper. Presentation only.

/** “Part 2  Questions 1–4”, over the task, as on the printed paper. */
export function ExamPartLine({ n, count }: { n: number; count: number }) {
  if (!n) return null;
  return (
    <div className="x-part">
      <b className="x-part-n">Part {n}</b>
      {count > 0 && <i className="x-part-qs">{count === 1 ? 'Question 1' : `Questions 1–${count}`}</i>}
    </div>
  );
}
