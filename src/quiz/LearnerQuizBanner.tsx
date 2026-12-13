// Games in lessons are retired: a lesson can no longer hold or host a game. A run started before
// that can still be joined from the learner's lesson while it is live.
/** In a learner's lesson: a game is being played live, join it. */
export function LearnerQuizBanner({ quiz }: { quiz: { runId: string; title: string } | null | undefined }) {
  if (!quiz?.runId) return null;
  return (
    <div className="lq-banner" role="status">
      <div>
        <strong>Game: {quiz.title}</strong>
        <br />
        <span>Your teacher has started a game.</span>
      </div>
      <a className="qz-btn" href={'/game?run=' + encodeURIComponent(quiz.runId)}>
        Join
      </a>
    </div>
  );
}
