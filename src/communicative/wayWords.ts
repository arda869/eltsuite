// Words for the settings that follow the way a task is done (Teach live → Interaction).
type Play = 'chain' | 'hands' | 'team' | 'solo';

/** One game for the whole class, scored in teams. The teams are the class's pairs or groups. */
export const TEAMS_LABEL = 'Play in teams: the pairs or groups you choose in Teach live';

/** Dominoes, on their own and in pairs or groups: the same four ways of playing, said for who is playing. */
export const DOMINO_PLAY_NAME: Record<'own' | 'groups', Record<Play, string>> = {
  own: { solo: 'Build the line, one tile at a time', chain: 'Put all the tiles in order', hands: 'Take turns from your own tiles', team: 'As a team: everyone places their own tiles' },
  groups: { team: 'As a team: everyone places their own tiles', hands: 'Take turns from your own tiles', chain: 'Put all the tiles in order', solo: 'A race: everyone builds their own line' },
};
export const DOMINO_PLAY_WHAT: Record<'own' | 'groups', Record<Play, string>> = {
  own: { solo: 'Each learner gets every tile and builds the line. One tile starts it.', chain: 'Each learner sees every tile, puts them in order and then checks.', hands: 'The tiles are shared out round the group. People take turns to place one, or pass.', team: 'The tiles are shared out round the group. Anyone can place one at any time, and the group finishes the line together.' },
  groups: { team: 'The tiles are shared out round the group. Anyone can place one at any time, and the group finishes the line together.', hands: 'The tiles are shared out round the group. People take turns to place one, or pass.', chain: 'Everyone sees every tile, puts them in order and then checks.', solo: 'Everyone gets every tile and builds their own line. One tile starts it.' },
};
