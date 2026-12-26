import type { Topic } from '../lib/classes';
import { Select } from './Select';

// Which topic a new lesson goes in: the same choice wherever a lesson is added to a class (your own
// lesson, one from the Resource Hub). A class with no topics has nothing to choose.
export function TopicChoice({ topics, value, onChange, className = 'field' }: { topics: Topic[]; value: string; onChange: (id: string) => void; className?: string }) {
  if (!topics.length) return null;
  return (
    <div className={className}><span>Topic</span>
      <Select value={value} label="Topic" options={[...topics.map((t) => ({ v: t.id, label: t.name })), { v: '', label: 'Not in a topic' }]} onChange={onChange} />
      {topics.find((t) => t.id === value)?.hidden && <span className="hint">Learners can’t see this topic yet.</span>}
    </div>
  );
}
