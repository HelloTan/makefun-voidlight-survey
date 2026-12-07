// The simulation of Voidlight Survey: ship physics, fuel, scanning, surveying,
// docking, star heat and scooping, the discovery log and the mission clock.
// Every step is fixed-size and draws only on the seeded stream, so a run from a
// seed is the same run every time.
import { FUEL, MISSION, SCORE, SHIP, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { STAR, allSites, createGalaxy, sitePosition } from './galaxy.js';

export const EVENT_NONE = 0;
export const EVENT_DISCOVERY = 1;
export const EVENT_DAMAGE = 2;
export const EVENT_OVER = 4;
export const EVENT_SCAN = 8;

const TAU = Math.PI * 2;

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Build a fresh world from a seed. The galaxy stream is seeded per seed. */
export function resetWorld(seed) {
  // One seeded stream for the whole world: the galaxy and the particles draw
  // from it, so a seed always builds the same map and the same run.
  const rng = createRandom(seed);
  const galaxy = createGalaxy(rng);
  const station = galaxy.station;
  return {
    seed,
    time: 0,
    galaxy,
    rng,
    state: {
      ship: {
        x: station.x + 90,
        y: station.y + 60,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        hull: SHIP.hull,
        fuel: FUEL.start,
      },
      credits: 120,
      he3: 0,
      relics: 0,
      data: 0,
      sitesSurveyed: 0,
      sitesTotal: MISSION.surveySites + 2,
      timeLeft: MISSION.duration,
      scanCooldown: 0,
      scanRadius: MISSION.scanBaseRadius,
      scanPulse: 0,
      scanRevealed: 0,
      lastScanCount: -1,
      surveying: null,
      surveyProgress: 0,
      scooping: false,
      docked: false,
      banner: null,
      bannerTime: 0,
      log: [
        { text: `Survey orders: chart ${MISSION.surveySites + 2} sites in the Vermilion Reach.`, kind: 'info' },
        { text: 'Meridian Station is home. Dock (E) to refuel and repair.', kind: 'info' },
      ],
      particles: [],
      over: false,
      complete: false,
      rank: '',
      finalScore: 0,
    },
  };
}

function addLog(world, text, kind = 'found') {
  const log = world.state.log;
  log.push({ text, kind });
  if (log.length > 7) log.splice(0, log.length - 7);
}

function addParticles(world, x, y, count, color, speed) {
  const state = world.state;
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * TAU;
    const v = speed * (0.4 + world.rng() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.5 + world.rng() * 0.7,
      age: 0,
      size: 1.5 + world.rng() * 2.5,
      color,
    });
  }
  if (state.particles.length > 260) state.particles.splice(0, state.particles.length - 260);
}

/** The nearest site the ship can survey right now, or null. */
export function nearestSurveyable(world) {
  const found = nearestSite(world);
  return found && found.d < MISSION.surveyRange + 120 ? found : null;
}

/** The nearest unsurveyed site at any distance, for steering at it. */
export function nearestSite(world) {
  const ship = world.state.ship;
  let best = null;
  let bestD = Infinity;
  for (const site of allSites(world.galaxy)) {
    if (site.surveyed || site.hidden) continue;
    const p = site.x !== undefined ? site : sitePosition(world.galaxy.planets.find((pl) => pl.name === site.planet), site);
    const d = distance(ship.x, ship.y, p.x, p.y);
    if (d < bestD) { bestD = d; best = { site, x: p.x, y: p.y, d }; }
  }
  return best;
}

function finishSurvey(world, target) {
  const state = world.state;
  const { site } = target;
  // Mark the original in the galaxy: allSites hands out copies.
  if (site.planet === null) {
    const anomaly = world.galaxy.anomalies.find((an) => an.id === site.id);
    if (anomaly) anomaly.surveyed = true;
  } else {
    const planet = world.galaxy.planets.find((pl) => pl.name === site.planet);
    const original = planet && planet.sites.find((s) => s.id === site.id);
    if (original) original.surveyed = true;
  }
  site.surveyed = true;
  const loot = site.loot;
  state.credits += loot.credits;
  state.he3 += loot.he3;
  state.data += loot.data;
  state.sitesSurveyed += 1;
  let banner = `Surveyed ${site.name}  +${loot.credits} CR  +${loot.he3} He-3`;
  if (site.planet === null) {
    state.relics += 1;
    state.scanRadius = MISSION.scanBaseRadius + MISSION.scanArtifactBonus * state.relics;
    banner = `RELIC RECOVERED: ${site.name}  Scanner range up!`;
    addLog(world, `Relic recovered at ${site.name}. Scanner range increased.`, 'relic');
    const hidden = world.galaxy.anomalies.find((an) => an.hidden);
    if (hidden) {
      hidden.hidden = false;
      addLog(world, `Long-range sweep found a new site: ${hidden.name}.`, 'info');
    }
  } else {
    addLog(world, `Surveyed ${site.name} on ${site.planet}  +${loot.credits} CR`, 'found');
  }
  state.banner = banner;
  state.bannerTime = 4;
  addParticles(world, target.x, target.y, 26, '#7df9ff', 130);
  return EVENT_DISCOVERY;
}

/**
 * One fixed step. `input` is { thrust, turn (-1|0|1), brake, scan, survey, dock }.
 * Returns an event bitmask.
 */
export function stepWorld(world, input) {
  const state = world.state;
  const ship = state.ship;
  let events = EVENT_NONE;
  world.time += STEP;
  state.timeLeft = Math.max(0, state.timeLeft - STEP);
  if (state.bannerTime > 0) state.bannerTime -= STEP;
  if (state.scanCooldown > 0) state.scanCooldown -= STEP;
  if (state.scanPulse > 0) state.scanPulse -= STEP * 2.2;

  // Planets drift along their orbits.
  for (const planet of world.galaxy.planets) {
    planet.angle += planet.orbitSpeed * STEP;
    planet.x = STAR.x + Math.cos(planet.angle) * planet.orbit;
    planet.y = STAR.y + Math.sin(planet.angle) * planet.orbit;
  }

  // Steering and thrust. Fuel only burns while thrusting.
  ship.angle += input.turn * SHIP.turnSpeed * STEP;
  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * STEP;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * STEP;
    ship.fuel = Math.max(0, ship.fuel - FUEL.thrustDrain * STEP);
    addParticles(world, ship.x - Math.cos(ship.angle) * 16, ship.y - Math.sin(ship.angle) * 16, 2, '#ffb347', 90);
  }
  if (input.brake) {
    const decay = Math.min(1, SHIP.brake * STEP);
    ship.vx -= ship.vx * decay;
    ship.vy -= ship.vy * decay;
  }
  const drag = 1 - SHIP.drag * STEP;
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * STEP;
  ship.y += ship.vy * STEP;

  // The map has edges: bounce softly back inside.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Star heat and scooping.
  const starD = distance(ship.x, ship.y, STAR.x, STAR.y);
  state.scooping = false;
  if (starD < STAR.heatRadius) {
    if (starD < STAR.scoopRadius && ship.fuel < FUEL.max) {
      state.scooping = true;
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.scoopRate * STEP);
    }
    ship.hull -= FUEL.scoopHeat * STEP * (starD < STAR.scoopRadius ? 1 : 0.45);
    events |= EVENT_DAMAGE;
  }

  // Planet collision: bounce off with a little damage.
  for (const planet of world.galaxy.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    const min = planet.size + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = (ship.x - planet.x) / d;
      const ny = (ship.y - planet.y) / d;
      ship.x = planet.x + nx * min;
      ship.y = planet.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.6 * into * nx;
        ship.vy -= 1.6 * into * ny;
        ship.hull -= Math.min(9, -into * 0.05);
        events |= EVENT_DAMAGE;
      }
    }
  }

  // Docking at Meridian Station: refuel and repair for credits.
  const station = world.galaxy.station;
  const dockD = distance(ship.x, ship.y, station.x, station.y);
  state.docked = dockD < MISSION.dockRange && speed < 60;
  if (state.docked && input.dock) {
    const fuelNeed = FUEL.max - ship.fuel;
    const fuelBuy = Math.min(fuelNeed, state.credits / FUEL.stationPrice);
    if (fuelBuy > 0.5) {
      ship.fuel += fuelBuy;
      state.credits -= fuelBuy * FUEL.stationPrice;
    }
    const hullNeed = SHIP.hull - ship.hull;
    const hullBuy = Math.min(hullNeed, state.credits / FUEL.repairPrice);
    if (hullBuy > 0.5) {
      ship.hull += hullBuy;
      state.credits -= hullBuy * FUEL.repairPrice;
    }
  }

  // Scanner: a ping that reveals sites and answers with a ring. A ping can
  // also pick up a hidden anomaly in range: that is how relics are found.
  if (input.scan && state.scanCooldown <= 0 && ship.fuel >= FUEL.scanCost) {
    ship.fuel -= FUEL.scanCost;
    state.scanCooldown = MISSION.scanCooldown;
    state.scanPulse = 1;
    let found = 0;
    for (const site of allSites(world.galaxy)) {
      if (site.surveyed || site.hidden) continue;
      const p = site.x !== undefined ? site : sitePosition(world.galaxy.planets.find((pl) => pl.name === site.planet), site);
      if (distance(ship.x, ship.y, p.x, p.y) < state.scanRadius) found += 1;
    }
    for (const anomaly of world.galaxy.anomalies) {
      if (!anomaly.hidden || anomaly.surveyed) continue;
      if (distance(ship.x, ship.y, anomaly.x, anomaly.y) < state.scanRadius) {
        anomaly.hidden = false;
        addLog(world, `Long-range sweep found a new site: ${anomaly.name}.`, 'relic');
        events |= EVENT_DISCOVERY;
      }
    }
    state.scanRevealed = found;
    if (found !== state.lastScanCount) {
      state.lastScanCount = found;
      addLog(world, `Scan ping: ${found} site${found === 1 ? '' : 's'} within range.`, 'info');
    }
    events |= EVENT_SCAN;
  }

  // Surveying: hold still and close to a site to chart it.
  const target = nearestSurveyable(world);
  if (input.survey && target && target.d < MISSION.surveyRange && speed < MISSION.surveyMaxSpeed) {
    state.surveying = target.site.id;
    state.surveyProgress += STEP / MISSION.surveyTime;
    addParticles(world, target.x, target.y, 1, '#9dff6e', 40);
    if (state.surveyProgress >= 1) {
      state.surveyProgress = 0;
      state.surveying = null;
      events |= finishSurvey(world, target);
    }
  } else {
    state.surveying = null;
    state.surveyProgress = 0;
  }

  // Particles age out.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.age += STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    if (p.age >= p.life) state.particles.splice(i, 1);
  }

  // Mission end: clock, hull, or every site charted.
  if (!state.over) {
    if (ship.hull <= 0) {
      ship.hull = 0;
      state.over = true;
      state.complete = false;
      addLog(world, 'Hull failure. The Meridian tows you home.', 'danger');
    } else if (state.sitesSurveyed >= state.sitesTotal) {
      state.over = true;
      state.complete = true;
      state.credits += SCORE.allSitesBonus;
      addLog(world, `All sites charted! Completion bonus +${SCORE.allSitesBonus} CR.`, 'relic');
    } else if (state.timeLeft <= 0) {
      state.over = true;
      state.complete = false;
      addLog(world, 'Mission clock expired. Report filed.', 'info');
    }
    if (state.over) {
      const timeBonus = state.complete ? Math.round(state.timeLeft) * SCORE.timeBonusPerSecond : 0;
      state.finalScore = state.data + Math.round(state.credits) + state.relics * SCORE.artifactBonus + timeBonus;
      const ratio = state.sitesSurveyed / state.sitesTotal;
      state.rank = ratio >= 1 ? 'Master Surveyor' : ratio >= 0.66 ? 'Senior Surveyor' : ratio >= 0.4 ? 'Surveyor' : ratio >= 0.2 ? 'Junior Surveyor' : 'Cadet';
      events |= EVENT_OVER;
    }
  }
  return events;
}

/** Steer helper for the autopilot: turn and thrust toward a point. */
export function steerToward(world, tx, ty) {
  const ship = world.state.ship;
  const wanted = angleTo(ship.x, ship.y, tx, ty);
  const delta = angleDelta(ship.angle, wanted);
  const d = distance(ship.x, ship.y, tx, ty);
  const speed = Math.hypot(ship.vx, ship.vy);
  const turn = delta > 0.12 ? 1 : delta < -0.12 ? -1 : 0;
  const thrust = Math.abs(delta) < 0.9 && d > 80;
  const brake = d < 220 && speed > 70;
  return { thrust, turn, brake };
}
