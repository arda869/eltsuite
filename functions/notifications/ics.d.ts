export type IcsEvent = { uid: string; seq: number; method: 'REQUEST' | 'CANCEL' | 'PUBLISH'; title: string; description?: string; location?: string; url?: string; start: number; mins: number; tz: string; rrule?: string; exdates?: number[]; last?: number; organizer?: { name: string; email: string }; attendee?: { email: string; name?: string } };
export function ics(ev: IcsEvent): string;
