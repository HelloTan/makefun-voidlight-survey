// The galaxy of Voidlight Survey: one star, five planets on slow orbits, a home
// station, an asteroid belt and two hidden anomaly sites. Everything is placed by
// the seeded stream, so a seed always builds the same map.
import { WORLD } from './config.js';
import { randomPick, randomRange } from './random.js';

export const STAR = {
  name: 'Solenne',
  x: WORLD.width / 2,
  y: WORLD.height / 2,
  radius: 150,
  scoopRadius: 260,
  heatRadius: 330,
};

const PLANET_DEFS = [
  {
    name: 'Ember', kind: 'lava', orbit: 340, size: 46, speed: 0.020,
    palette: ['#ff9a3d', '#e2481f', '#7a1e08'], sites: 2,
    blurb: 'A lava world, still cooling from its birth.',
  },
  {
    name: 'Tessel', kind: 'crystal', orbit: 560, size: 40, speed: -0.014,
    palette: ['#c9a7ff', '#7b5cff', '#3d2a8f'], sites: 2,
    blurb: 'Crystal plains that sing when the wind moves.',
  },
  {
    name: 'Marrow', kind: 'ocean', orbit: 780, size: 54, speed: 0.010,
    palette: ['#5fe8c8', '#1f8fbf', '#0b3d66'], sites: 3,
    blurb: 'A warm ocean under a thin, bright sky.',
  },
  {
    name: 'Choir', kind: 'gas', orbit: 1010, size: 78, speed: -0.007,
    palette: ['#ffd166', '#d99a2b', '#8a5a13'], sites: 2,
    blurb: 'A banded giant. Its moons hum in harmony.',
  },
  {
    name: 'Vesper', kind: 'ice', orbit: 1240, size: 44, speed: 0.005,
    palette: ['#dff4ff', '#8fc7e8', '#3d6f9e'], sites: 3,
    blurb: 'Ice fields under auroras that never sleep.',
  },
];

const SITE_NAMES = {
  lava: ['Caldera of First Light', 'Obsidian Flow Delta'],
  crystal: ['Choir of Glass Spires', 'Prism Hollow'],
  ocean: ['The Shallows of Marrow', 'Tidepool Archive', 'Blue Vent Gardens'],
  gas: ['Storm Eye of Choir', 'Shepherd Moon Relay'],
  ice: ['Aurora Shelf', 'Frozen Signal Array', 'White Deep Station'],
};

const SITE_LOOT = {
  lava: { credits: 140, he3: 6, data: 100 },
  crystal: { credits: 160, he3: 4, data: 100 },
  ocean: { credits: 130, he3: 8, data: 100 },
  gas: { credits: 180, he3: 22, data: 100 },
  ice: { credits: 150, he3: 10, data: 100 },
};

const ANOMALIES = [
  {
    name: 'The Silent Choir', kind: 'relic',
    blurb: 'Something old is singing here, in no language the ship knows.',
  },
  {
    name: 'Wreck of the Halcyon', kind: 'relic',
    blurb: 'A survey ship that never came home. Its log is intact.',
  },
];

/** Build the whole map from a seeded stream. Planets keep their orbit phase. */
export function createGalaxy(rng) {
  const planets = PLANET_DEFS.map((def, index) => {
    const angle = (index / PLANET_DEFS.length) * Math.PI * 2 + randomRange(rng, -0.3, 0.3);
    const sites = SITE_NAMES[def.kind].slice(0, def.sites).map((name, siteIndex) => ({
      id: `${def.name}-${siteIndex}`,
      name,
      planet: def.name,
      angle: (siteIndex / def.sites) * Math.PI * 2 + 0.6,
      distance: def.size + 34,
      surveyed: false,
      loot: SITE_LOOT[def.kind],
    }));
    return {
      ...def,
      angle,
      orbitSpeed: def.speed,
      x: STAR.x + Math.cos(angle) * def.orbit,
      y: STAR.y + Math.sin(angle) * def.orbit,
      sites,
    };
  });

  const station = {
    name: 'Meridian Station',
    x: STAR.x + 250,
    y: STAR.y - 430,
    radius: 34,
  };

  const belt = [];
  for (let i = 0; i < 46; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = 880 + rng() * 90;
    belt.push({
      x: STAR.x + Math.cos(a) * r,
      y: STAR.y + Math.sin(a) * r,
      radius: 3 + rng() * 6,
      shade: 0.3 + rng() * 0.3,
    });
  }

  const anomalies = ANOMALIES.map((def, index) => {
    const angle = 0.9 + index * 2.6 + randomRange(rng, -0.2, 0.2);
    const distance = 1420 + index * 90;
    return {
      ...def,
      id: `anomaly-${index}`,
      x: STAR.x + Math.cos(angle) * distance,
      y: STAR.y + Math.sin(angle) * distance,
      radius: 26,
      hidden: true,
      surveyed: false,
      loot: { credits: 260, he3: 12, data: 150 },
    };
  });

  const stars = [];
  for (let i = 0; i < 260; i += 1) {
    stars.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      size: 0.6 + rng() * 1.8,
      twinkle: rng() * Math.PI * 2,
      layer: i % 3,
    });
  }

  const nebulae = [];
  const nebulaHues = [265, 205, 320, 20];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      radius: 320 + rng() * 420,
      hue: randomPick(rng, nebulaHues),
      alpha: 0.05 + rng() * 0.05,
    });
  }

  return { planets, station, belt, anomalies, stars, nebulae };
}

/** Where a planet's site sits right now (sites ride their planet's orbit). */
export function sitePosition(planet, site) {
  const a = planet.angle + site.angle;
  return {
    x: planet.x + Math.cos(a) * site.distance,
    y: planet.y + Math.sin(a) * site.distance,
  };
}

/** Every surveyable site on the map, hidden ones included. */
export function allSites(galaxy) {
  const sites = [];
  for (const planet of galaxy.planets) {
    for (const site of planet.sites) sites.push({ ...site, hidden: false });
  }
  for (const anomaly of galaxy.anomalies) {
    sites.push({
      id: anomaly.id,
      name: anomaly.name,
      planet: null,
      angle: 0,
      distance: 0,
      surveyed: anomaly.surveyed,
      loot: anomaly.loot,
      hidden: anomaly.hidden,
      x: anomaly.x,
      y: anomaly.y,
    });
  }
  return sites;
}
