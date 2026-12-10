// The world: a seeded nine-region mountain pass, one @ adventurer, keyboard turns, one quest
// per seed, gear that gates danger, and a pass that changes behind you on the way back.
// Pure logic, no DOM: the same module runs in the browser and in a Node test harness.
//
// Map layout (78x34): regions are 24x10 inside, in a 3x3 grid. Region (cx, cy) spans
// x in [1+cx*25, 24+cx*25], y in [1+cy*11, 10+cy*11]; the walls between them sit at
// x = 25, 50 and y = 11, 22, each with one seeded pass gap per shared side.
//
// Tiles: '#' wall/rock  '.' floor  ',' grass  '"' tall grass  'T' tree  '~' water
// '=' chasm (needs rope)  '*' deep snow (1 HP/turn without warm coat)
// '%' cursed ground (1 HP/step without charm)  'D' dark cave (needs torch)
// 'S' shrine  'H' hut  'A' campfire/tent  '^' peak
// Items: ')' rope  '(' torch  '[' warm coat  ']' charm  'o' stone  '+' herb  '$' relic  '?' scroll
// Foes: 'w' wolf  'c' mountain cat  'e' eagle  'B' the beast. Player: '@'.
import { createRandom } from './random.js';
import {
  MAP_W, MAP_H, REGION_W, REGION_H, PLAYER_MAX_HP, HERB_HEAL, SNOW_DAMAGE, CURSE_DAMAGE,
  CAMPFIRE_HEAL, PLAYER_HIT, FOE_HIT, BEAST_HIT, SNEAK_FAIL_DAMAGE, FOE_HP, HUNT_RANGE,
  SNEAK_COVER, SNEAK_OPEN, STONE_CAT_FLEE, TORCH_BEAST_DAMAGE, REGIONS, QUESTS, GEAR,
  FOE_NAMES,
} from './config.js';

export const EVENT_OVER = 1;
export const EVENT_ENCOUNTER = 2;

const regionX0 = (cx) => 1 + cx * (REGION_W + 1);
const regionY0 = (cy) => 1 + cy * (REGION_H + 1);
const regionOf = (x, y) => Math.floor((x - 1) / (REGION_W + 1)) + 3 * Math.floor((y - 1) / (REGION_H + 1));
const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

function roll(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}
function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** A fresh, empty map: border walls, region walls, then the passes are carved. */
function buildMap(rng) {
  const map = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill('.'));
  for (let x = 0; x < MAP_W; x += 1) { map[0][x] = '#'; map[MAP_H - 1][x] = '#'; }
  for (let y = 0; y < MAP_H; y += 1) { map[y][0] = '#'; map[y][MAP_W - 1] = '#'; }
  // Internal walls.
  for (let y = 1; y < MAP_H - 1; y += 1) { map[y][25] = '#'; map[y][50] = '#'; }
  for (let x = 1; x < MAP_W - 1; x += 1) { map[11][x] = '#'; map[22][x] = '#'; }
  // One pass gap per shared side. Recorded so the return journey can seal one and open another.
  const passes = [];
  for (let cy = 0; cy < 3; cy += 1) {
    for (let cx = 0; cx < 2; cx += 1) {
      const x = 25 + cx * 25;
      const y = regionY0(cy) + 2 + Math.floor(rng() * (REGION_H - 4));
      map[y][x] = '.';
      passes.push({ x, y, vertical: true, regions: [cy * 3 + cx, cy * 3 + cx + 1] });
    }
  }
  for (let cy = 0; cy < 2; cy += 1) {
    for (let cx = 0; cx < 3; cx += 1) {
      const y = 11 + cy * 11;
      const x = regionX0(cx) + 2 + Math.floor(rng() * (REGION_W - 4));
      map[y][x] = '.';
      passes.push({ x, y, vertical: false, regions: [cy * 3 + cx, (cy + 1) * 3 + cx] });
    }
  }
  return { map, passes };
}

/** Carve a cross-shaped spine through a region so its passes always connect. */
function carveSpine(map, cx, cy) {
  const x0 = regionX0(cx);
  const y0 = regionY0(cy);
  const midX = x0 + Math.floor(REGION_W / 2);
  const midY = y0 + Math.floor(REGION_H / 2);
  for (let x = x0; x < x0 + REGION_W; x += 1) if (map[midY][x] === '#') map[midY][x] = '.';
  for (let y = y0; y < y0 + REGION_H; y += 1) if (map[y][midX] === '#') map[y][midX] = '.';
  return { midX, midY };
}

/** Scatter theme terrain, never on the spine, the passes, or a reserved tile. */
function scatter(map, rng, cx, cy, reserved, glyph, density) {
  const x0 = regionX0(cx);
  const y0 = regionY0(cy);
  const midX = x0 + Math.floor(REGION_W / 2);
  const midY = y0 + Math.floor(REGION_H / 2);
  for (let y = y0; y < y0 + REGION_H; y += 1) {
    for (let x = x0; x < x0 + REGION_W; x += 1) {
      if (map[y][x] !== '.') continue;
      if (x === midX || y === midY) continue;
      if (reserved.has(`${x},${y}`)) continue;
      if (rng() < density) map[y][x] = glyph;
    }
  }
}

function floorTiles(map, cx, cy) {
  const out = [];
  const x0 = regionX0(cx);
  const y0 = regionY0(cy);
  for (let y = y0; y < y0 + REGION_H; y += 1) {
    for (let x = x0; x < x0 + REGION_W; x += 1) {
      if (map[y][x] === '.') out.push({ x, y });
    }
  }
  return out;
}

export function createWorld(random) {
  const rng = random;
  let state = null;

  function reset(seed) {
    const s = seed ?? Math.floor(rng() * 4294967296);
    const r = createRandom(s);
    const quest = QUESTS[Math.floor(r() * QUESTS.length)];
    const { map, passes } = buildMap(r);
    const reserved = new Set();
    const items = [];
    const enemies = [];

    // Theme each region. The spine is carved first; scatter never touches it.
    const centres = [];
    for (let cy = 0; cy < 3; cy += 1) {
      for (let cx = 0; cx < 3; cx += 1) {
        const idx = cy * 3 + cx;
        const { midX, midY } = carveSpine(map, cx, cy);
        centres.push({ x: midX, y: midY });
        const theme = REGIONS[idx].theme;
        if (theme === 'camp') {
          map[midY][midX] = 'A';
          reserved.add(`${midX},${midY}`);
          scatter(map, r, cx, cy, reserved, ',', 0.25);
        } else if (theme === 'forest') {
          scatter(map, r, cx, cy, reserved, ',', 0.3);
          scatter(map, r, cx, cy, reserved, 'T', 0.16);
        } else if (theme === 'scree') {
          scatter(map, r, cx, cy, reserved, '#', 0.13);
          scatter(map, r, cx, cy, reserved, ',', 0.1);
        } else if (theme === 'shrine') {
          map[midY][midX] = 'S';
          reserved.add(`${midX},${midY}`);
          scatter(map, r, cx, cy, reserved, '%', 0.12);
        } else if (theme === 'gap') {
          scatter(map, r, cx, cy, reserved, '"', 0.25);
          // A dark cave pocket in the north-east corner: torch to enter, loot inside.
          for (let y = regionY0(cy); y < regionY0(cy) + 3; y += 1) {
            for (let x = regionX0(cx) + REGION_W - 4; x < regionX0(cx) + REGION_W; x += 1) {
              if (map[y][x] === '.') map[y][x] = 'D';
            }
          }
        } else if (theme === 'tarn') {
          for (let y = regionY0(cy) + 2; y < regionY0(cy) + 8; y += 1) {
            for (let x = regionX0(cx) + 7; x < regionX0(cx) + 17; x += 1) {
              const dx = (x - (regionX0(cx) + 12)) / 6;
              const dy = (y - (regionY0(cy) + 5)) / 3.4;
              if (dx * dx + dy * dy < 1 && map[y][x] === '.') map[y][x] = '~';
            }
          }
          scatter(map, r, cx, cy, reserved, ',', 0.15);
        } else if (theme === 'cliff') {
          // A chasm band down the middle: only rope lets you cross it.
          const bandX = regionX0(cx) + Math.floor(REGION_W / 2);
          for (let y = regionY0(cy); y < regionY0(cy) + REGION_H; y += 1) {
            if (map[y][bandX] === '.') map[y][bandX] = '=';
            if (map[y][bandX + 1] === '.') map[y][bandX + 1] = '=';
          }
          scatter(map, r, cx, cy, reserved, '#', 0.1);
        } else if (theme === 'hut') {
          map[midY][midX] = 'H';
          reserved.add(`${midX},${midY}`);
          scatter(map, r, cx, cy, reserved, ',', 0.25);
        } else if (theme === 'summit') {
          scatter(map, r, cx, cy, reserved, '*', 0.3);
          map[regionY0(cy)][regionX0(cx) + 2] = '^';
          map[regionY0(cy)][regionX0(cx) + REGION_W - 3] = '^';
        }
      }
    }

    // Gear, placed where the brief puts it: rope on the scree, torch at the shrine,
    // charm at the shrine, warm coat at the hut. Never two items on one tile: the
    // autopilot (and a player) must be able to take each one by standing on it.
    const taken = (x, y) => items.some((it) => it.x === x && it.y === y);
    const placeItem = (regionIdx, kind, nearCentre) => {
      const cx = regionIdx % 3;
      const cy = Math.floor(regionIdx / 3);
      const tiles = shuffle(r, floorTiles(map, cx, cy).filter((t) => !taken(t.x, t.y)));
      let spot = tiles[0];
      if (nearCentre) {
        const c = centres[regionIdx];
        tiles.sort((a, b) => (Math.abs(a.x - c.x) + Math.abs(a.y - c.y)) - (Math.abs(b.x - c.x) + Math.abs(b.y - c.y)));
        spot = tiles[0];
      }
      items.push({ x: spot.x, y: spot.y, kind });
      reserved.add(`${spot.x},${spot.y}`);
      return spot;
    };
    // Stones and herbs sit on the region spines (the paths a climber actually walks),
    // so they are found in passing rather than hidden in corners.
    const placeOnSpine = (regionIdx, kind) => {
      const cx = regionIdx % 3;
      const cy = Math.floor(regionIdx / 3);
      const x0 = regionX0(cx);
      const y0 = regionY0(cy);
      const midX = x0 + Math.floor(REGION_W / 2);
      const midY = y0 + Math.floor(REGION_H / 2);
      const tiles = [];
      for (let x = x0; x < x0 + REGION_W; x += 1) {
        if (map[midY][x] === '.' && !taken(x, midY)) tiles.push({ x, y: midY });
      }
      for (let y = y0; y < y0 + REGION_H; y += 1) {
        if (map[y][midX] === '.' && !taken(midX, y)) tiles.push({ x: midX, y });
      }
      if (tiles.length === 0) return;
      const spot = tiles[Math.floor(r() * tiles.length)];
      items.push({ x: spot.x, y: spot.y, kind });
    };
    placeItem(2, 'rope', false);
    placeItem(3, 'torch', false);
    placeItem(3, 'charm', true);
    placeItem(7, 'coat', true);
    // Scroll at the hut: the hermit's own words, repeating the clue.
    placeItem(7, 'scroll', true);
    for (let i = 0; i < 6; i += 1) placeOnSpine(pick(r, [1, 2, 4, 5]), 'stone');
    for (let i = 0; i < 4; i += 1) placeOnSpine(pick(r, [0, 1, 4, 7]), 'herb');
    // Stones inside the dark cave, for the torch-carrier.
    const caveTiles = [];
    for (let y = regionY0(1); y < regionY0(1) + 3; y += 1) {
      for (let x = regionX0(1) + REGION_W - 4; x < regionX0(1) + REGION_W; x += 1) {
        if (map[y][x] === 'D') caveTiles.push({ x, y });
      }
    }
    if (caveTiles.length >= 2) {
      items.push({ x: caveTiles[0].x, y: caveTiles[0].y, kind: 'stone' });
      items.push({ x: caveTiles[1].x, y: caveTiles[1].y, kind: 'herb' });
    }

    // The quest's target.
    if (quest.type === 'relic') {
      const c = centres[8];
      const rx = c.x;
      const ry = c.y + 1;
      if (!items.some((it) => it.x === rx && it.y === ry)) items.push({ x: rx, y: ry, kind: 'relic' });
      else items.push({ x: c.x + 1, y: ry, kind: 'relic' });
    }

    // Foes.
    const placeFoe = (regionIdx, kind) => {
      const cx = regionIdx % 3;
      const cy = Math.floor(regionIdx / 3);
      const tiles = shuffle(r, floorTiles(map, cx, cy));
      const spot = tiles.find((t) => !items.some((it) => it.x === t.x && it.y === t.y));
      if (!spot) return;
      enemies.push({ x: spot.x, y: spot.y, kind, hp: FOE_HP[kind], maxHp: FOE_HP[kind], calm: 0 });
    };
    placeFoe(1, 'w'); placeFoe(1, 'w'); placeFoe(4, 'w'); placeFoe(5, 'w');
    placeFoe(4, 'e'); placeFoe(6, 'c'); placeFoe(8, 'c');
    if (quest.type === 'beast') {
      // The beast dens east of the chasm: you need the rope to reach it.
      const cx = 0;
      const cy = 2;
      const tiles = floorTiles(map, cx, cy).filter((t) => t.x > regionX0(cx) + REGION_W / 2 + 2);
      const spot = tiles.length ? tiles[Math.floor(r() * tiles.length)] : centres[6];
      enemies.push({ x: spot.x, y: spot.y, kind: 'B', hp: FOE_HP.B, maxHp: FOE_HP.B, calm: 0 });
    }

    const camp = centres[0];
    state = {
      seed: s,
      map,
      passes,
      quest,
      stage: 0, // 0 seeking, 1 objective done (returning), 2 finished
      returning: false,
      changed: false,
      player: { x: camp.x, y: camp.y - 1, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP },
      enemies,
      items,
      gear: { rope: false, torch: false, coat: false, charm: false },
      stones: 0,
      herbs: 0,
      turns: 0,
      kills: 0,
      drivenOff: 0,
      damageTaken: 0,
      regionsVisited: new Set([0]),
      gearFound: 0,
      log: [
        `Seed ${s} — ${quest.title}.`,
        `CLUE: ${quest.clue}`,
        'Find gear. Gear opens the way. Return to camp alive.',
      ],
      encounter: null,
      over: false,
      won: false,
      cause: '',
      shrineBroken: false,
      beastGone: false,
    };
    return state;
  }

  function tileAt(x, y) {
    return inBounds(x, y) ? state.map[y][x] : '#';
  }
  function foeAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y) || null;
  }
  function itemAt(x, y) {
    return state.items.find((i) => i.x === x && i.y === y) || null;
  }
  function hasGear(kind) {
    return state.gear[kind];
  }
  function passable(x, y) {
    const t = tileAt(x, y);
    if (t === '#' || t === 'T' || t === '~') return false;
    if (t === '=' && !hasGear('rope')) return false;
    if (t === 'D' && !hasGear('torch')) return false;
    return true;
  }
  function log(msg) {
    state.log.push(msg);
    if (state.log.length > 40) state.log.shift();
  }
  function hurt(amount, why) {
    state.player.hp -= amount;
    state.damageTaken += amount;
    log(`-${amount} HP: ${why}.`);
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      state.over = true;
      state.won = false;
      state.cause = why;
      log('You fall. The mountain keeps you.');
    }
  }

  /** The pass changes behind you: seal the high pass, open a goat track, shift patrols. */
  function triggerReturnChange() {
    if (state.changed) return;
    state.changed = true;
    state.returning = true;
    state.stage = 1;
    // Seal the pass between Hermit Hut (7) and the Summit (8): a rockslide.
    const seal = state.passes.find((p) => !p.vertical && p.regions[0] === 7 && p.regions[1] === 8);
    if (seal) {
      state.map[seal.y][seal.x] = '#';
      if (state.map[seal.y][seal.x + 1] === '.') state.map[seal.y][seal.x + 1] = '#';
      if (state.map[seal.y][seal.x - 1] === '.') state.map[seal.y][seal.x - 1] = '#';
    }
    // Open a new goat track between the Tarn (5) and the Summit (8).
    const gy = 22;
    const gx = regionX0(2) + 4 + Math.floor(createRandom(state.seed + 77)() * (REGION_W - 8));
    state.map[gy][gx] = '.';
    log('THE PASS HAS CHANGED!');
    log('Rockslide seals the high road to the summit.');
    log('A goat track opens below the tarn (6/9 -> 9/9).');
    log('Fresh wolf tracks: the patrols have shifted.');
    // Patrol shift: two fresh wolves on the return route.
    const spots = [{ x: gx, y: gy - 2 }, { x: regionX0(1) + 20, y: regionY0(2) + 5 }];
    for (const spot of spots) {
      if (passable(spot.x, spot.y) && !foeAt(spot.x, spot.y)) {
        state.enemies.push({ x: spot.x, y: spot.y, kind: 'w', hp: FOE_HP.w, maxHp: FOE_HP.w, calm: 0 });
      }
    }
  }

  function afterStepOnTile() {
    const { x, y } = state.player;
    const t = tileAt(x, y);
    state.regionsVisited.add(regionOf(x, y));
    if (t === '*' && !hasGear('coat')) hurt(SNOW_DAMAGE, 'the summit snow bites through your clothes');
    if (t === '%' && !hasGear('charm')) hurt(CURSE_DAMAGE, 'the cursed ground burns');
    if (t === 'A' && state.player.hp < state.player.maxHp) {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + CAMPFIRE_HEAL);
    }
    if (t === 'S' && state.quest.type === 'curse' && state.stage === 0) {
      if (hasGear('charm')) {
        state.shrineBroken = true;
        log('You raise the charm. The shrine curse breaks like ice!');
        log(state.quest.done);
        triggerReturnChange();
      } else {
        hurt(3, 'the shrine curse lashes out — you need a charm');
        log('The shrine hums. Something here wants a charm.');
      }
    }
    if (t === 'A' && state.stage === 1 && !state.over) {
      state.over = true;
      state.won = true;
      state.stage = 2;
      log('You made it home. The mountain lets you go — this time.');
    }
  }

  function enemyTurn() {
    const p = state.player;
    for (const e of [...state.enemies]) {
      if (state.over) break;
      if (e.calm > 0) { e.calm -= 1; continue; }
      const dist = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
      // The beast is territorial, not a hunter: it only closes in from close by.
      const range = e.kind === 'B' ? 3 : HUNT_RANGE;
      let dx = 0;
      let dy = 0;
      if (dist <= range) {
        // Hunt: step along the axis with the bigger gap, seeded tie-break.
        if (Math.abs(p.x - e.x) >= Math.abs(p.y - e.y)) dx = Math.sign(p.x - e.x);
        else dy = Math.sign(p.y - e.y);
        if (createRandom(state.seed + state.turns * 31 + e.x * 7 + e.y * 13)() < 0.5 && dx !== 0 && dy === 0) {
          if (p.y !== e.y) { dy = Math.sign(p.y - e.y); dx = 0; }
        }
      } else if (createRandom(state.seed + state.turns * 17 + e.x * 3 + e.y * 5)() < 0.25) {
        const dir = pick(createRandom(state.seed + state.turns + e.x + e.y), [[1, 0], [-1, 0], [0, 1], [0, -1]]);
        [dx, dy] = dir;
      }
      if (dx === 0 && dy === 0) continue;
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (nx === p.x && ny === p.y) {
        // Contact opens the encounter: the player gets the tactical choice, not a free bite.
        state.encounter = { foe: e, foeHp: e.hp };
        log(`${FOE_NAMES[e.kind][0].toUpperCase() + FOE_NAMES[e.kind].slice(1)} closes in! Choose: 1 fight, 2 stone, 3 sneak, 4 retreat.`);
        break;
      }
      if (passable(nx, ny) && !foeAt(nx, ny)) { e.x = nx; e.y = ny; }
    }
  }

  /** One player turn: move, wait, or pick up. Returns event flags. */
  function step(action) {
    if (state.over || state.encounter) return 0;
    let events = 0;
    const p = state.player;
    if (action.get) {
      const item = itemAt(p.x, p.y);
      if (item) {
        state.items = state.items.filter((i) => i !== item);
        if (item.kind === 'stone') { state.stones += 1; log('Picked up a stone. (Throw it in a fight: key 2.)'); }
        else if (item.kind === 'herb') { state.herbs += 1; log('Picked up a herb. (Press E to eat one: +6 HP.)'); }
        else if (item.kind === 'relic') {
          state.gearFound += 1;
          log('You lift the Sun Idol. It is warm as a coal.');
          log(state.quest.done);
          triggerReturnChange();
        } else if (item.kind === 'scroll') {
          log(`The hermit's scroll: "${state.quest.clue}"`);
        } else {
          state.gear[item.kind] = true;
          state.gearFound += 1;
          log(`Picked up the ${GEAR[item.kind].name}. (${GEAR[item.kind].opens}.)`);
        }
      } else {
        log('Nothing here to pick up.');
      }
    } else if (action.herb) {
      if (state.herbs > 0 && p.hp < p.maxHp) {
        state.herbs -= 1;
        p.hp = Math.min(p.maxHp, p.hp + HERB_HEAL);
        log(`Ate a herb. +${HERB_HEAL} HP.`);
      } else if (state.herbs <= 0) log('No herbs left.');
      else log('Already at full health.');
    } else {
      const nx = p.x + (action.dx || 0);
      const ny = p.y + (action.dy || 0);
      if (action.dx === 0 && action.dy === 0) {
        log('You wait, listening to the mountain.');
      } else {
        const foe = foeAt(nx, ny);
        if (foe) {
          state.encounter = { foe, foeHp: foe.hp };
          events |= EVENT_ENCOUNTER;
          log(`${FOE_NAMES[foe.kind][0].toUpperCase() + FOE_NAMES[foe.kind].slice(1)} blocks the trail! Choose: 1 fight, 2 stone, 3 sneak, 4 retreat.`);
          return events;
        }
        if (!passable(nx, ny)) {
          const t = tileAt(nx, ny);
          if (t === '=') log('A chasm. You need a rope to cross.');
          else if (t === 'D') log('Darkness swallows the cave. You need a torch.');
          else if (t === '~') log('Black water. No crossing here.');
          else log('Blocked.');
          return events;
        }
        p.x = nx;
        p.y = ny;
        afterStepOnTile();
        if (state.over) return EVENT_OVER;
      }
    }
    state.turns += 1;
    if (!state.over) enemyTurn();
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  /**
   * Resolve one choice in an open encounter. 1 fight, 2 throw stone, 3 sneak, 4 retreat.
   * Every choice has a price, and the wrong one can kill you.
   */
  function chooseEncounter(option) {
    const enc = state.encounter;
    if (!enc) return 0;
    const foe = enc.foe;
    const p = state.player;
    const rng = createRandom(state.seed * 1000 + state.turns * 13 + foe.x * 3 + foe.y * 7 + option);
    let events = 0;
    if (option === 1) {
      const dmg = roll(rng, PLAYER_HIT[0], PLAYER_HIT[1]);
      foe.hp -= dmg;
      log(`You strike ${FOE_NAMES[foe.kind]} for ${dmg}.`);
      if (foe.hp <= 0) {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.kills += 1;
        if (foe.kind === 'B') {
          state.beastGone = true;
          log('THE BEAST falls! The cliff is quiet again.');
          log(state.quest.done);
          triggerReturnChange();
        } else log(`${FOE_NAMES[foe.kind][0].toUpperCase() + FOE_NAMES[foe.kind].slice(1)} is down.`);
        state.encounter = null;
      } else {
        const back = foe.kind === 'B' ? roll(rng, BEAST_HIT[0], BEAST_HIT[1]) : roll(rng, FOE_HIT[0], FOE_HIT[1]);
        hurt(back, `${FOE_NAMES[foe.kind]} hits back`);
        if (!state.over) log('It is still standing. Choose again: 1 fight, 2 stone, 3 sneak, 4 retreat.');
      }
    } else if (option === 2) {
      if (state.stones <= 0) { log('No stones to throw! Choose again.'); return 0; }
      state.stones -= 1;
      if (foe.kind === 'B') {
        log('The stone bounces off the beast. It does not even blink.');
      } else if (foe.kind === 'c' && rng() > STONE_CAT_FLEE) {
        log('The cat dodges the stone — and pounces!');
        hurt(SNEAK_FAIL_DAMAGE, 'the mountain cat rakes you');
        state.encounter = null;
      } else {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.drivenOff += 1;
        log(`The stone cracks past ${FOE_NAMES[foe.kind]}'s ear. It flees!`);
        state.encounter = null;
      }
    } else if (option === 3) {
      const region = regionOf(p.x, p.y);
      const cover = region === 1 || region === 4;
      const odds = cover ? SNEAK_COVER : SNEAK_OPEN;
      if (rng() < odds) {
        foe.calm = 3;
        log(`You slip past ${FOE_NAMES[foe.kind]} in the ${cover ? 'cover' : 'open ground'}. It does not see you.`);
        state.encounter = null;
      } else {
        log(`You step on a twig. ${FOE_NAMES[foe.kind]} spins around!`);
        hurt(SNEAK_FAIL_DAMAGE, `${FOE_NAMES[foe.kind]} bites as you stumble back`);
        state.encounter = null;
      }
    } else if (option === 5) {
      if (foe.kind !== 'B') { log('Nothing here to brandish a torch at. Choose again.'); return 0; }
      if (!hasGear('torch')) { log('You have no torch! Choose again.'); return 0; }
      foe.hp -= TORCH_BEAST_DAMAGE;
      log(`You thrust the torch at THE BEAST. It flinches, scorched for ${TORCH_BEAST_DAMAGE}.`);
      if (foe.hp <= 0) {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.kills += 1;
        state.beastGone = true;
        log('THE BEAST falls, blinded and burned! The cliff is quiet again.');
        log(state.quest.done);
        triggerReturnChange();
        state.encounter = null;
      }
    } else if (option === 4) {
      const dx = Math.sign(p.x - foe.x);
      const dy = Math.sign(p.y - foe.y);
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (passable(nx, ny) && !foeAt(nx, ny)) {
        p.x = nx;
        p.y = ny;
        log('You give ground, step by step.');
      } else log('No room to retreat!');
      foe.calm = 0;
      state.encounter = null;
      state.turns += 1;
      enemyTurn();
    }
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  function regionName() {
    const idx = regionOf(state.player.x, state.player.y);
    return `${idx + 1}/9 — ${REGIONS[idx].name}`;
  }

  function gearList() {
    const got = Object.keys(GEAR).filter((k) => state.gear[k]).map((k) => GEAR[k].name);
    if (state.quest.type === 'relic' && state.stage >= 1) got.push('Sun Idol');
    return got;
  }

  return {
    reset,
    step,
    chooseEncounter,
    tileAt,
    foeAt,
    itemAt,
    passable,
    regionName,
    gearList,
    get state() { return state; },
  };
}
