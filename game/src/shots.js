// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot (steer at the nearest unsurveyed site, brake close in,
// survey when slow and in range, scan when ready), so the frame is what a real
// game looks like and the same seed always gives the same frame.
import { MISSION, STEP } from './config.js';
import { allSites, sitePosition, STAR } from './galaxy.js';
import { EVENT_OVER, nearestSite, nearestSurveyable, stepWorld, steerToward } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 30;
const SURVEY_SECONDS = 120;
const END_LIMIT_SECONDS = 600;

/**
 * A detour point around an obstacle the straight line to the target would
 * cross: the star's heat zone, or a planet. Returns the target itself when
 * the line is clear. Recomputed every step, so the ship curves around.
 */
function avoidObstacles(world, tx, ty) {
  const ship = world.state.ship;
  const obstacles = [
    { x: STAR.x, y: STAR.y, r: 400 },
    // Just outside a planet's collision ring (size + ship radius): the sites
    // sit at size + 34, so this radius must stay well under that, or the
    // ship could never reach a site on the planet's far side.
    ...world.galaxy.planets.map((p) => ({ x: p.x, y: p.y, r: p.size + 20 })),
  ];
  for (const ob of obstacles) {
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((ob.x - ship.x) * dx + (ob.y - ship.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ship.x + dx * t;
    const cy = ship.y + dy * t;
    const d = Math.hypot(ob.x - cx, ob.y - cy);
    if (d < ob.r) {
      const away = Math.hypot(cx - ob.x, cy - ob.y) || 1;
      return {
        x: ob.x + ((cx - ob.x) / away) * (ob.r + 30),
        y: ob.y + ((cy - ob.y) / away) * (ob.r + 30),
      };
    }
  }
  return { x: tx, y: ty };
}

function autopilot(world) {
  const state = world.state;
  const ship = state.ship;
  if (state.scanCooldown <= 0 && ship.fuel > 10) return { thrust: false, turn: 0, brake: false, scan: true, survey: false, dock: false };
  // Low on fuel: go home and refuel, whatever the next site is.
  const target = nearestSite(world);
  const station = world.galaxy.station;
  if (ship.fuel < 45 || !target) {
    const waypoint = avoidObstacles(world, station.x, station.y);
    const steer = steerToward(world, waypoint.x, waypoint.y);
    return { ...steer, scan: false, survey: false, dock: true };
  }
  const near = nearestSurveyable(world);
  if (near && near.d < MISSION.surveyRange && Math.hypot(ship.vx, ship.vy) < MISSION.surveyMaxSpeed) {
    return { thrust: false, turn: 0, brake: true, scan: false, survey: true, dock: false };
  }
  const waypoint = avoidObstacles(world, target.x, target.y);
  const steer = steerToward(world, waypoint.x, waypoint.y);
  return { ...steer, scan: false, survey: false, dock: false };
}

/**
 * Set `world` to the named scene and return the screen to draw and the best
 * score to show. Unknown names stage the title scene.
 */
export function stageShot(name, world) {
  if (name === 'play' || name === 'survey' || name === 'end') {
    const limit = name === 'play' ? PLAY_SECONDS : name === 'survey' ? SURVEY_SECONDS : END_LIMIT_SECONDS;
    const wantSurveys = name === 'survey' ? 3 : 0;
    for (let index = 0; index < limit / STEP; index += 1) {
      const events = stepWorld(world, autopilot(world));
      if (events & EVENT_OVER) break;
      if (wantSurveys > 0 && world.state.sitesSurveyed >= wantSurveys) {
        // Let the discovery banner land, then hold the frame.
        for (let j = 0; j < 45; j += 1) stepWorld(world, autopilot(world));
        break;
      }
    }
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: over ? world.state.finalScore : 0 };
  }
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    stepWorld(world, { thrust: false, turn: 0, brake: false, scan: false, survey: false, dock: false });
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

/** Every site the map holds, for the autopilot's target list. */
export function listSites(world) {
  return allSites(world.galaxy);
}

export { sitePosition };
