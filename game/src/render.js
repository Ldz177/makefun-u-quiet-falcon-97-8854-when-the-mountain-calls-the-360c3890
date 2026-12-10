// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is monospace ASCII on canvas: the map on the left, a legible panel
// on the right (seed, region, quest, clue, gear, HP, log), and overlays for the title,
// the encounter choice, the pause and the run's end.
import { MAP_W, MAP_H, PALETTE, REGIONS, FOE_NAMES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const W = 1280;
const H = 720;
const MAP_X = 8;
const MAP_Y = 44;
const CELL_W = 10;
const CELL_H = 19;
const MAP_FONT = '16px "Courier New", Courier, monospace';
const PANEL_X = 800;
const PANEL_W = 472;
const PANEL_FONT = '15px "Courier New", Courier, monospace';
const PANEL_BOLD = 'bold 15px "Courier New", Courier, monospace';
const HEADER_FONT = 'bold 20px "Courier New", Courier, monospace';
const FOOTER_FONT = '13px "Courier New", Courier, monospace';
const CREDITS = 'All ASCII art original · no external assets';

const TILE_COLORS = {
  '.': PALETTE.floor, ',': PALETTE.grass, '"': '#8fbf6f', T: PALETTE.tree,
  '#': PALETTE.wall, '~': PALETTE.water, '=': PALETTE.chasm, '*': PALETTE.snow,
  '%': PALETTE.cursed, D: PALETTE.cave, S: PALETTE.shrine, H: PALETTE.hut,
  A: PALETTE.fire, '^': '#f0f0f0',
};
const ITEM_COLORS = {
  rope: '#7fd4ff', torch: '#ff9a3c', coat: '#9fd4ff', charm: '#c58cff',
  stone: '#cfd6dd', herb: PALETTE.herb, relic: PALETTE.relic, scroll: '#ffffff',
};
const FOE_COLORS = { w: PALETTE.wolf, c: PALETTE.cat, e: PALETTE.eagle, B: PALETTE.beast };

function wrap(text, max) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + (line ? ' ' : '') + word).length > max) {
      if (line) lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / W, height / H);
    view.x = (width - W * view.scale) / 2;
    view.y = (height - H * view.scale) / 2;
  }

  function text(value, x, y, font, color, align = 'left') {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawMap(state) {
    context.font = MAP_FONT;
    context.textAlign = 'left';
    context.textBaseline = 'top';
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const t = state.map[y][x];
        context.fillStyle = TILE_COLORS[t] || PALETTE.floor;
        context.fillText(t, MAP_X + x * CELL_W, MAP_Y + y * CELL_H);
      }
    }
    // Items, foes, then the player on top.
    for (const item of state.items) {
      context.fillStyle = ITEM_COLORS[item.kind] || '#ffffff';
      const glyph = { rope: ')', torch: '(', coat: '[', charm: ']', stone: 'o', herb: '+', relic: '$', scroll: '?' }[item.kind];
      context.fillText(glyph, MAP_X + item.x * CELL_W, MAP_Y + item.y * CELL_H);
    }
    for (const foe of state.enemies) {
      context.fillStyle = FOE_COLORS[foe.kind];
      context.fillText(foe.kind, MAP_X + foe.x * CELL_W, MAP_Y + foe.y * CELL_H);
    }
    const p = state.player;
    context.fillStyle = '#3a2f00';
    context.fillRect(MAP_X + p.x * CELL_W - 1, MAP_Y + p.y * CELL_H, CELL_W + 1, CELL_H);
    context.fillStyle = PALETTE.player;
    context.font = 'bold 16px "Courier New", Courier, monospace';
    context.fillText('@', MAP_X + p.x * CELL_W, MAP_Y + p.y * CELL_H);
  }

  function drawHeader(state) {
    text('WHEN THE MOUNTAIN CALLS', 8, 28, HEADER_FONT, PALETTE.header);
    text(`SEED ${state.seed}`, W - 8, 28, HEADER_FONT, PALETTE.muted, 'right');
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(8, 36);
    context.lineTo(W - 8, 36);
    context.stroke();
  }

  function drawFooter(state) {
    const controls = 'Move: Arrows / WASD / HJKL   . wait   G get   E herb   1-4 in a fight   P pause';
    text(controls, 8, 712, FOOTER_FONT, PALETTE.muted);
    text(CREDITS, W - 8, 712, FOOTER_FONT, PALETTE.muted, 'right');
  }

  function hpBar(hp, maxHp) {
    const filled = Math.round((hp / maxHp) * 12);
    return `[${'#'.repeat(filled)}${'-'.repeat(12 - filled)}]`;
  }

  function drawPanel(state, best) {
    const x = PANEL_X;
    let y = MAP_Y + 4;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x - 8, MAP_Y - 4, PANEL_W, MAP_H * CELL_H + 8);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x - 8, MAP_Y - 4, PANEL_W, MAP_H * CELL_H + 8);

    const line = (value, font, color) => {
      text(value, x, y, font || PANEL_FONT, color || PALETTE.text);
      y += 21;
    };
    const blank = () => { y += 10; };

    const regionIdx = Math.floor((state.player.x - 1) / 25) + 3 * Math.floor((state.player.y - 1) / 11);
    const region = REGIONS[Math.max(0, Math.min(8, regionIdx))];
    line(`REGION ${regionIdx + 1}/9 — ${region.name}`, PANEL_BOLD, PALETTE.header);
    line(region.blurb, PANEL_FONT, PALETTE.muted);
    blank();
    line(`QUEST: ${state.quest.title}`, PANEL_BOLD, PALETTE.text);
    for (const l of wrap(`CLUE: ${state.quest.clue}`, 50)) line(l, PANEL_FONT, '#c9b458');
    blank();
    const hpColor = state.player.hp <= 6 ? PALETTE.danger : PALETTE.good;
    line(`HP ${state.player.hp}/${state.player.maxHp} ${hpBar(state.player.hp, state.player.maxHp)}`, PANEL_BOLD, hpColor);
    line(`TURNS ${state.turns}   KILLS ${state.kills}   DRIVEN OFF ${state.drivenOff}`, PANEL_FONT, PALETTE.text);
    blank();
    const gearNames = [];
    if (state.gear.rope) gearNames.push('rope');
    if (state.gear.torch) gearNames.push('torch');
    if (state.gear.coat) gearNames.push('warm coat');
    if (state.gear.charm) gearNames.push('charm');
    if (state.quest.type === 'relic' && state.stage >= 1) gearNames.push('SUN IDOL');
    line(`GEAR: ${gearNames.length ? gearNames.join(', ') : 'none yet — find it!'}`, PANEL_FONT, PALETTE.text);
    line(`STONES ${state.stones}   HERBS ${state.herbs}`, PANEL_FONT, PALETTE.text);
    line(`PASS: ${state.changed ? 'CHANGED! Rockslide + goat track' : 'OPEN'}`, PANEL_BOLD, state.changed ? PALETTE.danger : PALETTE.good);
    if (state.stage === 1) line('RETURN TO BASE CAMP (1/9) — the fire!', PANEL_BOLD, PALETTE.good);
    blank();
    line('— LOG —', PANEL_FONT, PALETTE.muted);
    const recent = state.log.slice(-7);
    for (const msg of recent) {
      for (const l of wrap(msg, 50)) line(l, PANEL_FONT, PALETTE.muted);
    }
    if (best > 0) {
      blank();
      line(`Best victory: ${best} turns`, PANEL_FONT, PALETTE.muted);
    }
  }

  function drawBox(cx, cy, w, h) {
    const x = cx - w / 2;
    const y = cy - h / 2;
    context.fillStyle = 'rgba(10, 12, 18, 0.96)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.header;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.lineWidth = 1;
    return { x, y };
  }

  function drawEncounter(state) {
    const enc = state.encounter;
    if (!enc) return;
    const foe = enc.foe;
    const name = FOE_NAMES[foe.kind];
    const box = drawBox(MAP_X + (MAP_W * CELL_W) / 2, MAP_Y + 320, 620, 360);
    let y = box.y + 44;
    text(`${name[0].toUpperCase() + name.slice(1)} blocks the trail!`, box.x + 24, y, 'bold 20px "Courier New", Courier, monospace', PALETTE.danger);
    y += 34;
    text(`It has ${foe.hp} HP. You have ${state.player.hp} HP and ${state.stones} stone(s). Every choice has a price.`, box.x + 24, y, PANEL_FONT, PALETTE.text);
    y += 40;
    const options = [
      ['1', 'FIGHT — trade blows. You hit 3-5, it hits back 2-4. Kill it or bleed.'],
      ['2', `THROW A STONE — needs 1 stone (${state.stones} left). Wolf/eagle flees; cat may dodge.`],
      ['3', 'SNEAK PAST — 60% in cover, 45% in the open. Fail and it bites for 4.'],
      ['4', 'RETREAT — give ground one step. It may follow. Costs the turn.'],
    ];
    if (foe.kind === 'B') {
      options[1] = ['2', 'THROW A STONE — the beast ignores stones. Do not waste one.'];
      options.push(['5', 'BRANDISH TORCH — needs a torch. Burns the beast for 4, no reply.']);
    }
    for (const [key, desc] of options) {
      for (const l of wrap(`[${key}] ${desc}`, 62)) {
        text(l, box.x + 24, y, PANEL_FONT, PALETTE.text);
        y += 21;
      }
      y += 4;
    }
    y += 6;
    text('Press 1-4 (5 for the beast). Choose wrong and you die.', box.x + 24, y, PANEL_BOLD, PALETTE.header);
  }

  function drawTitle(state, best) {
    context.fillStyle = 'rgba(10, 12, 18, 0.82)';
    context.fillRect(MAP_X, MAP_Y, MAP_W * CELL_W, MAP_H * CELL_H);
    const cx = MAP_X + (MAP_W * CELL_W) / 2;
    let y = MAP_Y + 60;
    const art = [
      '               /\\',
      '              /  \\        /\\',
      '             / /\\ \\      /  \\',
      '            / /  \\ \\    / /\\ \\',
      '           /_/    \\_\\  /_/  \\_\\',
    ];
    context.font = 'bold 18px "Courier New", Courier, monospace';
    context.fillStyle = PALETTE.snow;
    context.textAlign = 'center';
    for (const l of art) { context.fillText(l, cx, y); y += 22; }
    y += 18;
    text('WHEN THE MOUNTAIN CALLS', cx, y, 'bold 34px "Courier New", Courier, monospace', PALETTE.header, 'center');
    y += 44;
    text('An ASCII roguelike — nine regions, one quest, no way back the same.', cx, y, '18px "Courier New", Courier, monospace', PALETTE.text, 'center');
    y += 40;
    text(`SEED ${state.seed}   ·   ${state.quest.title}`, cx, y, PANEL_BOLD, PALETTE.text, 'center');
    y += 30;
    for (const l of wrap(`CLUE: ${state.quest.clue}`, 64)) {
      text(l, cx, y, PANEL_FONT, '#c9b458', 'center');
      y += 21;
    }
    y += 26;
    text('Move Arrows / WASD · G get gear · E eat herb · . wait · P pause', cx, y, PANEL_FONT, PALETTE.muted, 'center');
    y += 30;
    text('PRESS ENTER TO BEGIN THE CLIMB', cx, y, 'bold 20px "Courier New", Courier, monospace', PALETTE.good, 'center');
    y += 44;
    if (best > 0) {
      text(`Best victory: ${best} turns`, cx, y, PANEL_FONT, PALETTE.muted, 'center');
      y += 28;
    }
    text(CREDITS, cx, y, FOOTER_FONT, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    // Centred on the map, so the panel stays readable beside it.
    const cx = MAP_X + (MAP_W * CELL_W) / 2;
    const box = drawBox(cx, H / 2, 760, 430);
    let y = box.y + 64;
    const title = state.won ? 'THE SUMMIT IS YOURS' : 'THE MOUNTAIN KEEPS YOU';
    text(title, cx, y, 'bold 32px "Courier New", Courier, monospace', state.won ? PALETTE.good : PALETTE.danger, 'center');
    y += 48;
    const outcome = state.won
      ? `${state.quest.title} — done. You walked out of the pass alive.`
      : `You died: ${state.cause || 'the mountain'}. Death ends the run.`;
    for (const l of wrap(outcome, 66)) {
      text(l, cx, y, '18px "Courier New", Courier, monospace', PALETTE.text, 'center');
      y += 26;
    }
    y += 16;
    const stats = [
      `Turns: ${state.turns}`,
      `Regions visited: ${state.regionsVisited.size} / 9`,
      `Foes slain: ${state.kills}   Driven off: ${state.drivenOff}`,
      `Damage taken: ${state.damageTaken}   Gear found: ${state.gearFound}`,
      `Quest: ${state.quest.title} — ${state.won ? 'COMPLETE' : state.stage === 1 ? 'objective done, died on the way home' : 'unfinished'}`,
      `Pass on the way back: ${state.changed ? 'CHANGED (rockslide + goat track)' : 'unchanged — you never got that far'}`,
    ];
    for (const s of stats) {
      text(s, cx, y, PANEL_FONT, PALETTE.text, 'center');
      y += 24;
    }
    y += 18;
    if (state.won && (!best || state.turns < best)) {
      text(`New best victory: ${state.turns} turns!`, cx, y, PANEL_BOLD, PALETTE.good, 'center');
      y += 28;
    }
    text('PRESS ENTER TO CLIMB AGAIN', cx, y, 'bold 18px "Courier New", Courier, monospace', PALETTE.header, 'center');
    y += 34;
    text(CREDITS, cx, y, FOOTER_FONT, PALETTE.muted, 'center');
  }

  function drawPaused() {
    const box = drawBox(W / 2, H / 2, 420, 150);
    text('PAUSED', W / 2, box.y + 66, 'bold 28px "Courier New", Courier, monospace', PALETTE.text, 'center');
    text('Press P to resume', W / 2, box.y + 104, PANEL_FONT, PALETTE.muted, 'center');
  }

  /** Paint one frame: header, map, panel, footer, then the screen's overlay. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHeader(state);
    drawMap(state);
    drawPanel(state, best);
    drawFooter(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (state.encounter) drawEncounter(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
