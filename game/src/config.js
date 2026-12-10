// Every tuning number, colour and name in one place. The map is a fixed 78x34 tile grid:
// nine regions in a 3x3 layout, each 24x10 inside, split by one-tile walls with a single
// pass gap per shared side. The renderer draws it at 1280x720, so no rule here depends on
// the screen size.

export const MAP_W = 78;
export const MAP_H = 34;
export const REGION_W = 24;
export const REGION_H = 10;

/** Player health and damage numbers. */
export const PLAYER_MAX_HP = 20;
export const HERB_HEAL = 6;
export const SNOW_DAMAGE = 1;
export const CURSE_DAMAGE = 1;
export const CAMPFIRE_HEAL = 1;

/** Melee: the player hits 3-5, a wolf or cat hits back 2-4, the beast 3-6. */
export const PLAYER_HIT = [3, 5];
export const FOE_HIT = [2, 4];
export const BEAST_HIT = [3, 6];
export const SNEAK_FAIL_DAMAGE = 4;

/** Enemy health. */
export const FOE_HP = { w: 6, c: 8, e: 5, B: 14 };
/** How close an enemy must be to start hunting the player. */
export const HUNT_RANGE = 5;

/** Sneak odds: 60% in cover (pine forest / windy gap grass), 45% in the open. */
export const SNEAK_COVER = 0.6;
export const SNEAK_OPEN = 0.45;
/** A thrown stone drives a wolf or eagle off outright; a cat only 60% of the time. */
export const STONE_CAT_FLEE = 0.6;
/** A brandished torch burns the beast for 4 and it cannot hit back that round. */
export const TORCH_BEAST_DAMAGE = 4;

export const REGIONS = [
  { name: 'BASE CAMP',   theme: 'camp',   blurb: 'Tents, a fire, the smell of pine smoke.' },
  { name: 'PINE FOREST', theme: 'forest', blurb: 'Tall pines. Something moves between them.' },
  { name: 'SCREE SLOPE', theme: 'scree',  blurb: 'Loose rock underfoot. Watch your step.' },
  { name: 'OLD SHRINE',  theme: 'shrine', blurb: 'Cold stones, old offerings, a held breath.' },
  { name: 'WINDY GAP',   theme: 'gap',    blurb: 'Wind funnels through. A dark cave mouth.' },
  { name: 'COLD TARN',   theme: 'tarn',   blurb: 'Black water, still as glass.' },
  { name: 'THE CLIFF',   theme: 'cliff',  blurb: 'A sheer drop. A chasm cuts the way.' },
  { name: 'HERMIT HUT',  theme: 'hut',    blurb: 'Smoke from one chimney. Someone lives here.' },
  { name: 'THE SUMMIT',  theme: 'summit', blurb: 'Snow, thin air, and the top of the world.' },
];

/** The three quests a seed can set. targetRegion is 0-based (region 9 = index 8). */
export const QUESTS = [
  {
    type: 'relic',
    title: 'Recover the Sun Idol',
    targetRegion: 8,
    targetName: 'THE SUMMIT (9/9)',
    clue: 'The hermit points UP: the Sun Idol sleeps at THE SUMMIT (9/9), past the snow.',
    done: 'You hold the Sun Idol. Get back to Base Camp alive.',
  },
  {
    type: 'curse',
    title: 'Break the Shrine Curse',
    targetRegion: 3,
    targetName: 'OLD SHRINE (4/9)',
    clue: 'A weathered sign reads: the curse sits at the OLD SHRINE (4/9). Bring a charm.',
    done: 'The curse is broken. Get back to Base Camp alive.',
  },
  {
    type: 'beast',
    title: 'Drive Out the Beast',
    targetRegion: 6,
    targetName: 'THE CLIFF (7/9)',
    clue: 'Claw marks point EAST: the beast dens beyond the chasm at THE CLIFF (7/9).',
    done: 'The beast is gone. Get back to Base Camp alive.',
  },
];

/** Gear: the tile glyph, the panel name, and what it opens. */
export const GEAR = {
  rope:  { glyph: ')', name: 'rope',      opens: 'Cross the chasm at the Cliff' },
  torch: { glyph: '(', name: 'torch',     opens: 'Enter the dark cave in the Gap' },
  coat:  { glyph: '[', name: 'warm coat', opens: 'Walk the summit snow unharmed' },
  charm: { glyph: ']', name: 'charm',     opens: 'Stand on cursed shrine ground' },
};
export const ITEM_GLYPH = { stone: 'o', herb: '+', relic: '$', scroll: '?' };

export const FOE_NAMES = { w: 'a wolf', c: 'a mountain cat', e: 'an eagle', B: 'THE BEAST' };

export const PALETTE = {
  backdrop: '#0d0f14',
  header: '#e8c15a',
  text: '#e8e6da',
  muted: '#8b93a3',
  panel: '#151a22',
  panelEdge: '#2a3040',
  floor: '#9aa5b1',
  grass: '#6a8f5f',
  tree: '#3f7a3a',
  wall: '#5a6472',
  rock: '#7a7468',
  water: '#3a7ca8',
  chasm: '#c0392b',
  snow: '#dfe8f0',
  cursed: '#9b59b6',
  cave: '#4a4a55',
  shrine: '#d4af37',
  hut: '#c98a4b',
  fire: '#ff9a3c',
  player: '#ffd700',
  wolf: '#b0b8c0',
  cat: '#e0a060',
  eagle: '#e8e8e8',
  beast: '#ff5555',
  relic: '#ffd700',
  item: '#7fd4ff',
  herb: '#7ddc7d',
  danger: '#ff6b5e',
  good: '#7ddc7d',
};

/** Where the best (fewest-turns) victory is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best-turns';
