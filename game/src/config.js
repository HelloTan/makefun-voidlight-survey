// Tuning for Voidlight Survey: every number the world, renderer and autopilot share.
// One place to tune the feel: thrust, fuel, survey times, scan, clock and scoring.
export const STEP = 1 / 60;
export const WORLD = { width: 3400, height: 2200 };

export const SHIP = {
  radius: 14,
  turnSpeed: 3.4,
  thrust: 260,
  brake: 2.2, // velocity decay per second while braking
  maxSpeed: 320,
  drag: 0.12, // passive velocity decay per second
  hull: 100,
};

export const FUEL = {
  max: 100,
  thrustDrain: 2.6,
  scanCost: 2,
  start: 100,
  stationPrice: 0.35, // credits per unit of fuel at Meridian Station
  repairPrice: 0.8, // credits per unit of hull at Meridian Station
  scoopRate: 14, // fuel per second while scooping near the star
  scoopHeat: 9, // hull damage per second while scooping
};

export const MISSION = {
  duration: 480, // seconds on the mission clock
  surveySites: 12,
  surveyTime: 2.6, // seconds holding a survey to complete it
  surveyRange: 86,
  surveyMaxSpeed: 46,
  scanCooldown: 6,
  scanBaseRadius: 620,
  scanArtifactBonus: 260,
  dockRange: 120,
};

export const SCORE = {
  siteData: 100,
  creditPerSite: 120,
  artifactBonus: 250,
  allSitesBonus: 500,
  timeBonusPerSecond: 2,
};

export const VIEW = { width: 1280, height: 800 };
export const BEST_KEY = 'voidlight-survey-best';
