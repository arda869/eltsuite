import type { HubActivity } from './catalog';

export const grouping = (interaction: string) => interaction.split(/\s*[,;·]\s*/)[0] || interaction;
/** Screen and Paper, or only one of them, from how the activity is taught. */
export const mediumOf = (activity: Pick<HubActivity, 'mode'>): 'Screen and Paper' | 'Paper' | 'Screen' => activity.mode === 'Face-to-face only' ? 'Paper' : activity.mode === 'Online only' ? 'Screen' : 'Screen and Paper';
