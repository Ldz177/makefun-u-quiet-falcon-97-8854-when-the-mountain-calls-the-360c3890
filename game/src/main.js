// Boot and the one loop: the game is turn-based, so a frame only acts on a queued key
// press (one keydown is exactly one turn) and otherwise just repaints. The game moves
// between four screens: title, play, paused and game over.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_GET, ACTION_HERB, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, seed);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let best = readBest();
  world.reset(seed);

  // Screen readers (and anyone watching the page's text) hear the screen changes and the log.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.title}. ${world.state.quest.clue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.won && (!best || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.won ? `Victory in ${world.state.turns} turns.` : `You died: ${world.state.cause}.`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        renderer.draw(world.state, screen, best);
        return;
      }
      if (world.state.encounter) {
        const choice = input.takeChoice();
        if (choice >= 1 && choice <= 5) {
          const events = world.chooseEncounter(choice);
          if (events & EVENT_OVER) endGame();
          else if (world.state.over) endGame();
          else announce(world.state.log[world.state.log.length - 1] ?? '');
        }
        renderer.draw(world.state, screen, best);
        return;
      }
      let acted = false;
      if (actions & ACTION_GET) {
        world.step({ get: true });
        acted = true;
      } else if (actions & ACTION_HERB) {
        world.step({ herb: true });
        acted = true;
      }
      const move = input.takeMove();
      if (move) {
        const events = world.step({ dx: move[0], dy: move[1] });
        acted = true;
        if (events & EVENT_OVER || world.state.over) endGame();
      }
      if (acted) announce(world.state.log[world.state.log.length - 1] ?? '');
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting foes close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to begin the climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
