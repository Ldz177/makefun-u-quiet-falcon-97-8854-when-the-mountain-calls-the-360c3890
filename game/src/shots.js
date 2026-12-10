// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by a deterministic autopilot: every turn it runs a
// Dijkstra search to its goal (danger tiles cost extra — snow without a coat, cursed ground
// without a charm, tiles next to a foe — so it walks around trouble where it can), takes
// one step, picks up what it steps on, eats a herb when hurt, and fights its way out of
// any encounter it bumps into. The same seed always gives the same frame: every die roll
// in the world is seeded, and the pilot never rolls.
import { MAP_W, MAP_H } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Cost of stepping on a tile: danger costs extra, so the pilot routes around it. */
function stepCost(world, x, y) {
  const state = world.state;
  const t = world.tileAt(x, y);
  let cost = 1;
  if (t === '*' && !state.gear.coat) cost += 20;
  if (t === '%' && !state.gear.charm) cost += 20;
  if (state.enemies.some((e) => Math.abs(e.x - x) + Math.abs(e.y - y) <= 1)) cost += 6;
  // Give the beast a wide berth unless the goal is the beast itself: walking into
  // its territory unprepared is how climbers die.
  const beast = state.enemies.find((e) => e.kind === 'B');
  if (beast && Math.abs(beast.x - x) + Math.abs(beast.y - y) <= 4) cost += 30;
  return cost;
}

/** Cheapest path (Dijkstra) from the player to the nearest tile satisfying `goal`. */
function cheapestPath(world, goal) {
  const state = world.state;
  const start = { x: state.player.x, y: state.player.y };
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(start.x, start.y), 0]]);
  const prev = new Map([[key(start.x, start.y), null]]);
  const open = [start];
  while (open.length > 0) {
    // The open list is tiny; a linear minimum is fine.
    let best = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (dist.get(key(open[i].x, open[i].y)) < dist.get(key(open[best].x, open[best].y))) best = i;
    }
    const cur = open.splice(best, 1)[0];
    if (goal(cur.x, cur.y) && !(cur.x === start.x && cur.y === start.y)) {
      const path = [];
      let node = cur;
      while (node && !(node.x === start.x && node.y === start.y)) {
        path.unshift(node);
        node = prev.get(key(node.x, node.y));
      }
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (!world.passable(nx, ny)) continue;
      if (world.foeAt(nx, ny)) continue;
      const nd = dist.get(key(cur.x, cur.y)) + stepCost(world, nx, ny);
      if (dist.has(key(nx, ny)) && dist.get(key(nx, ny)) <= nd) continue;
      dist.set(key(nx, ny), nd);
      prev.set(key(nx, ny), cur);
      open.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Fight out of an open encounter: stone for a wolf or eagle, torch for the beast, else fists. */
function resolveEncounter(world) {
  const state = world.state;
  let guard = 0;
  while (state.encounter && guard < 20 && !state.over) {
    const foe = state.encounter.foe;
    if (foe.kind === 'B' && state.gear.torch) world.chooseEncounter(5);
    else if (state.stones > 0 && (foe.kind === 'w' || foe.kind === 'e')) world.chooseEncounter(2);
    else world.chooseEncounter(1);
    guard += 1;
  }
}

/**
 * Slip out of an open encounter without killing anything: sneak past. The foe stays
 * alive (and calm for a few turns), so the play scene still has a wolf to bump into.
 */
function resolveEncounterGentle(world) {
  if (world.state.encounter) world.chooseEncounter(3);
}

/**
 * Walk to the nearest tile satisfying `goal`, one re-planned step at a time. Returns
 * 'done', 'over', or 'stuck'. Picks up items stepped on and eats a herb when hurt.
 * With `gentle`, encounters on the way are slipped past, never fought: the foes stay
 * alive for the scene that needs them.
 */
function driveTo(world, goal, maxTurns, gentle) {
  const state = world.state;
  const resolve = () => { if (gentle) resolveEncounterGentle(world); else resolveEncounter(world); };
  let stuckTurns = 0;
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (state.over) return 'over';
    if (state.encounter) { resolve(); continue; }
    if (goal(state.player.x, state.player.y)) return 'done';
    if (state.player.hp <= 8 && state.herbs > 0) { world.step({ herb: true }); continue; }
    const path = cheapestPath(world, goal);
    if (!path || path.length === 0) {
      // No way through right now (a foe is standing on the only pass): wait a turn
      // so the foes move, then try again. Give up only after a long standstill.
      stuckTurns += 1;
      if (stuckTurns > 40) return 'stuck';
      world.step({ dx: 0, dy: 0 });
      if (state.encounter) { resolve(); continue; }
      if (state.over) return 'over';
      continue;
    }
    stuckTurns = 0;
    const next = path[0];
    const events = world.step({ dx: Math.sign(next.x - state.player.x), dy: Math.sign(next.y - state.player.y) });
    if (events & EVENT_OVER || state.over) return 'over';
    if (state.encounter) { resolve(); continue; }
    const item = world.itemAt(state.player.x, state.player.y);
    if (item) {
      world.step({ get: true });
      if (state.over) return 'over';
    }
  }
  return 'stuck';
}

/** A goal that is true on the tile holding an item of the given kind (or null if none). */
function itemGoal(world, kind) {
  const item = world.state.items.find((i) => i.kind === kind);
  return item ? (x, y) => x === item.x && y === item.y : null;
}

/** A goal that is true on a tile next to a foe of the given kind. */
function foeGoal(world, kind) {
  const foe = world.state.enemies.find((e) => e.kind === kind);
  return foe ? (x, y) => Math.abs(x - foe.x) + Math.abs(y - foe.y) === 1 : null;
}

function tileGoal(world, glyph) {
  let spot = null;
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      if (world.tileAt(x, y) === glyph) spot = { x, y };
    }
  }
  return spot ? (x, y) => x === spot.x && y === spot.y : null;
}

/** Gear up for the climb: rope first, then the warm coat, then the torch. */
function gearUp(world) {
  for (const kind of ['rope', 'coat', 'torch']) {
    const goal = itemGoal(world, kind);
    if (goal) driveTo(world, goal, 500);
    if (world.state.over) return;
  }
}

/** Finish the seed's one quest, by the real rules. */
function finishQuest(world) {
  const state = world.state;
  if (state.quest.type === 'relic') {
    const goal = itemGoal(world, 'relic');
    if (goal) driveTo(world, goal, 700);
  } else if (state.quest.type === 'curse') {
    const charm = itemGoal(world, 'charm');
    if (charm) driveTo(world, charm, 500);
    const shrine = tileGoal(world, 'S');
    if (shrine) driveTo(world, shrine, 500);
  } else {
    const goal = foeGoal(world, 'B');
    if (goal) {
      driveTo(world, goal, 700);
      if (!state.encounter && !state.over) {
        const beast = state.enemies.find((e) => e.kind === 'B');
        if (beast) world.step({ dx: Math.sign(beast.x - state.player.x), dy: Math.sign(beast.y - state.player.y) });
      }
      resolveEncounter(world);
    }
  }
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world, seed) {
  world.reset(seed);
  const state = world.state;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  // The play scene: walk to the nearest wolf and bump it, so the real encounter menu
  // opens. The wolf moves too, so retry the approach until the bump lands.
  if (name === 'play') {
    for (let attempt = 0; attempt < 6 && !world.state.encounter && !world.state.over; attempt += 1) {
      const goal = foeGoal(world, 'w');
      if (!goal) break;
      const outcome = driveTo(world, goal, 500, true);
      if (outcome === 'done' && !world.state.encounter) {
        const foe = world.state.enemies.find((e) => e.kind === 'w');
        if (foe) world.step({ dx: Math.sign(foe.x - state.player.x), dy: Math.sign(foe.y - state.player.y) });
      }
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }

  // The return and end scenes: gear up, finish the quest (the pass changes the moment
  // the objective is taken), then walk home. The end scene walks all the way to the
  // campfire for the victory screen; the return scene stops partway back, with the
  // changed pass and the quest item on screen.
  gearUp(world);
  if (!world.state.over) finishQuest(world);

  const camp = tileGoal(world, 'A');
  if (name === 'end') {
    if (camp) driveTo(world, camp, 1200);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.turns };
  }

  if (camp) {
    // Walk home, but stop while still a good way out: this scene is the journey
    // back, not the arrival. Never walk into the campfire (that would end the run).
    // A foe that closes in on the way back is fought off, not a reason to stop.
    for (let walked = 0; walked < 40 && !world.state.over; walked += 1) {
      if (world.state.encounter) { resolveEncounter(world); continue; }
      const path = cheapestPath(world, camp);
      if (!path || path.length === 0) break;
      if (path.length <= 12) break;
      const next = path[0];
      const events = world.step({ dx: Math.sign(next.x - state.player.x), dy: Math.sign(next.y - state.player.y) });
      if (events & EVENT_OVER || world.state.over) break;
      if (world.state.encounter) { resolveEncounter(world); continue; }
      const item = world.itemAt(state.player.x, state.player.y);
      if (item) world.step({ get: true });
    }
  }
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
}
