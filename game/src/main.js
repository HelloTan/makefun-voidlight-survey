// Boot and the one loop of Voidlight Survey: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is there.
// Screens: title, play, paused, game over.
//
// ?seed=N fixes the galaxy. ?shot=start|play|survey|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { resetWorld, stepWorld, EVENT_DAMAGE, EVENT_DISCOVERY, EVENT_OVER, EVENT_SCAN, nearestSurveyable } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = resetWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  document.body.classList.add('shot-mode');
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, {});
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => {
    // Click to set course: translate the click into world space for the pilot.
    const camX = Math.max(0, Math.min(world.state.ship.x - 640, 3400 - 1280));
    const camY = Math.max(0, Math.min(world.state.ship.y - 400, 2200 - 800));
    navWorld = { x: x + camX, y: y + camY };
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let navWorld = null;
  let thrusting = false;
  let nearSite = null;
  let lastSurveyQuarter = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    const fresh = resetWorld(seed);
    world.galaxy = fresh.galaxy;
    world.state = fresh.state;
    world.time = 0;
    world.rng = fresh.rng;
    navWorld = null;
    accumulator = 0;
    lastSurveyQuarter = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startHum();
    announce('Surveying. Find the sites, mind your fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.stopHum();
    if (world.state.finalScore > best) {
      best = world.state.finalScore;
      saveBest(best);
    }
    announce(`Mission over. Rank ${world.state.rank}. Score ${world.state.finalScore}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopHum();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      audio.startHum();
      announce('Surveying.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title drifts: the world idles behind it.
      stepWorld(world, { thrust: false, turn: 0, brake: false, scan: false, survey: false, dock: false });
      return;
    }
    const base = input.read();
    if (input.takeScan()) base.scan = true;
    // Click-to-fly: the pilot steers at the clicked point until it arrives.
    if (navWorld && screen === SCREEN_PLAY) {
      const dx = navWorld.x - world.state.ship.x;
      const dy = navWorld.y - world.state.ship.y;
      const d = Math.hypot(dx, dy);
      if (d < 50) {
        navWorld = null;
        input.clearNav();
      } else {
        const wanted = Math.atan2(dy, dx);
        let delta = wanted - world.state.ship.angle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        base.turn = delta > 0.12 ? 1 : delta < -0.12 ? -1 : 0;
        base.thrust = Math.abs(delta) < 0.9;
        base.brake = d < 140 && Math.hypot(world.state.ship.vx, world.state.ship.vy) > 60;
      }
    }
    thrusting = base.thrust && world.state.ship.fuel > 0;
    const events = stepWorld(world, base);
    if (events & EVENT_DISCOVERY) audio.discovery();
    if (events & EVENT_DAMAGE) audio.damage();
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_OVER) endGame();
    // A soft tick each quarter of a survey, so holding E feels like progress.
    if (world.state.surveying) {
      const quarter = Math.floor(world.state.surveyProgress * 4);
      if (quarter > lastSurveyQuarter) audio.surveyTick();
      lastSurveyQuarter = quarter;
    } else {
      lastSurveyQuarter = 0;
    }
    audio.setHum(thrusting ? 1 : 0);
    const target = nearestSurveyable(world);
    nearSite = target && target.d < 200 ? { name: target.site.name, d: target.d } : null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, { thrusting, navWorld, nearSite });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopHum();
      announce('Paused.');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });

  announce('Voidlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
