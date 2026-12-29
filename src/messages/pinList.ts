/** The most chats a person can pin; firestore.rules says the same. */
export const MOST_PINS = 5;
/** What the pins become; null when there are five already. Chats that are gone give their place back. */
export function pinsAfter(pins: string[], id: string, on: boolean, chats: { id: string }[]): string[] | null {
  const kept = pins.filter((p) => p !== id && chats.some((c) => c.id === p));
  return !on ? kept : kept.length >= MOST_PINS ? null : [...kept, id];
}
