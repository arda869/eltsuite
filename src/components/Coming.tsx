import './coming.css';

// On a phone a class, a lesson and a chat opened for the first time stand there from the first frame: their bar and their
// name are real, and quiet shapes keep the place of what is on its way. On a computer these places say that they load, as before.

export const Lines = ({ n }: { n: number }) => <>{Array.from({ length: n }, (_, i) => <i key={i} />)}</>;
export const Said = ({ children }: { children: string }) => <span className="sr-only" role="status">{children}</span>;

export const TaskComing = () => <div className="coming-task"><Said>Opening the lesson…</Said><div aria-hidden="true"><b /><Lines n={5} /></div></div>;
export const ChatWords = () => <div className="coming-chat"><Said>Opening the chat…</Said><div aria-hidden="true"><i /><i /><i className="is-mine" /><i /></div></div>;
