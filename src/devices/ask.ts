// “As a learner” from an activity's settings opens the lesson's desk of devices at that activity. The lesson says here
// that it has a desk; where nothing does (a Collab document, a phone), nobody is offered one.
export type DeskAsk = { /** A device for each part of the activity. */ roles: number; /** The activity to begin at. */ at: string };
let desk: ((ask: DeskAsk) => void) | null = null;
export const hasDesk = () => !!desk;
export const askDesk = (ask: DeskAsk) => desk?.(ask);
export function onAskDesk(open: (ask: DeskAsk) => void) { desk = open; return () => { if (desk === open) desk = null; }; }
