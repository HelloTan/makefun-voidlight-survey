// The renderer of Voidlight Survey: one canvas, everything drawn in code. No
// images, no fonts loaded from anywhere: gradients, shapes and system type only.
// The camera follows the ship; the HUD, the log, the minimap and the banners
// are drawn on top. Screens: title, play, paused, over.
import { FUEL, MISSION, SHIP, VIEW, WORLD } from './config.js';
import { STAR, sitePosition } from './galaxy.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashName(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function bar(ctx, x, y, w, h, ratio, fill, label) {
  ctx.fillStyle = 'rgba(6, 12, 28, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(ratio, 0, 1)), h - 2);
  ctx.strokeStyle = 'rgba(160, 200, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#dfeaff';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function cameraFor(ship) {
    const camX = clamp(ship.x - VIEW.width / 2, 0, Math.max(0, WORLD.width - VIEW.width));
    const camY = clamp(ship.y - VIEW.height / 2, 0, Math.max(0, WORLD.height - VIEW.height));
    return { x: camX, y: camY };
  }

  function toScreen(cam, wx, wy) {
    return { x: wx - cam.x, y: wy - cam.y };
  }

  function drawBackground(world, cam, time) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, '#070b1f');
    g.addColorStop(0.55, '#0a1030');
    g.addColorStop(1, '#120e2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    for (const neb of world.galaxy.nebulae) {
      const p = toScreen(cam, neb.x, neb.y);
      if (p.x < -neb.radius || p.x > VIEW.width + neb.radius || p.y < -neb.radius || p.y > VIEW.height + neb.radius) continue;
      const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, neb.radius);
      rg.addColorStop(0, `hsla(${neb.hue}, 80%, 60%, ${neb.alpha})`);
      rg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(p.x - neb.radius, p.y - neb.radius, neb.radius * 2, neb.radius * 2);
    }

    for (const star of world.galaxy.stars) {
      const par = [0.25, 0.5, 1][star.layer];
      const sx = (((star.x - cam.x * par) % WORLD.width) + WORLD.width) % WORLD.width;
      const sy = (((star.y - cam.y * par) % WORLD.height) + WORLD.height) % WORLD.height;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
      ctx.globalAlpha = tw * (0.35 + star.layer * 0.25);
      ctx.fillStyle = star.layer === 2 ? '#cfe4ff' : '#8fa8d8';
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(cam) {
    const p = toScreen(cam, STAR.x, STAR.y);
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, STAR.scoopRadius + 90);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    glow.addColorStop(0.35, 'rgba(255, 150, 60, 0.20)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, STAR.scoopRadius + 90, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(p.x - 30, p.y - 30, 10, p.x, p.y, STAR.radius);
    body.addColorStop(0, '#fff7d6');
    body.addColorStop(0.45, '#ffd166');
    body.addColorStop(1, '#e2600f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, STAR.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 200, 110, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, STAR.scoopRadius, 0, Math.PI * 2);
    ctx.setLineDash([6, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    // Keep the label on screen when the star sits near the viewport edge.
    const labelX = clamp(p.x, 210, VIEW.width - 210);
    ctx.fillText('SOLENNE — scoop fuel inside the ring, mind the heat', labelX, p.y + STAR.radius + 20);
  }

  function drawPlanet(cam, planet, time) {
    const p = toScreen(cam, planet.x, planet.y);
    if (p.x < -planet.size - 40 || p.x > VIEW.width + planet.size + 40 || p.y < -planet.size - 40 || p.y > VIEW.height + planet.size + 40) return;
    const shade = ctx.createRadialGradient(
      p.x - planet.size * 0.35, p.y - planet.size * 0.4, planet.size * 0.1,
      p.x, p.y, planet.size,
    );
    shade.addColorStop(0, planet.palette[0]);
    shade.addColorStop(0.6, planet.palette[1]);
    shade.addColorStop(1, planet.palette[2]);
    if (planet.kind === 'gas') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, planet.size, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = shade;
      ctx.fillRect(p.x - planet.size, p.y - planet.size, planet.size * 2, planet.size * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(p.x - planet.size, p.y + i * planet.size * 0.34, planet.size * 2, planet.size * 0.1);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, planet.size * 1.5, planet.size * 0.34, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(p.x, p.y, planet.size, 0, Math.PI * 2);
      ctx.fill();
      const seed = hashName(planet.name);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let i = 0; i < 4; i += 1) {
        const a = seed * 6.28 + i * 1.7;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * planet.size * 0.45, p.y + Math.sin(a) * planet.size * 0.4, planet.size * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      if (planet.kind === 'ice') {
        ctx.strokeStyle = 'rgba(220, 245, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, planet.size + 7, 0.3 + 0.1 * Math.sin(time * 0.8), 2.4 + 0.1 * Math.sin(time * 0.8));
        ctx.stroke();
      }
      if (planet.kind === 'crystal') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.moveTo(p.x - 8, p.y - planet.size * 0.5);
        ctx.lineTo(p.x + 4, p.y - planet.size * 0.9);
        ctx.lineTo(p.x + 12, p.y - planet.size * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(180, 210, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.size + 1, 0, Math.PI * 2);
    ctx.stroke();
    // Labels stay out of the HUD strip at the top of the screen. Name and
    // charted count share one line, so they never collide with a site label
    // sitting above or below the planet.
    if (p.y - planet.size - 10 < 58) return;
    const done = planet.sites.filter((s) => s.surveyed).length;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(`${planet.name.toUpperCase()}  ·  ${done}/${planet.sites.length} sites`, p.x, p.y - planet.size - 10);
  }

  function drawSite(cam, planet, site, time, surveying) {
    const pos = sitePosition(planet, site);
    const p = toScreen(cam, pos.x, pos.y);
    if (p.x < -40 || p.x > VIEW.width + 40 || p.y < -40 || p.y > VIEW.height + 40) return;
    const pulse = 0.6 + 0.4 * Math.sin(time * 3 + hashName(site.id) * 6);
    if (site.surveyed) {
      ctx.fillStyle = '#9dff6e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.strokeStyle = `rgba(125, 249, 255, ${0.5 + 0.4 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7df9ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bff6ff';
    ctx.fillText(site.name, p.x, p.y - 18);
    if (surveying === site.id) {
      ctx.strokeStyle = '#9dff6e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (surveying.progress ?? 0));
      ctx.stroke();
    }
  }

  function drawStation(cam, world) {
    const p = toScreen(cam, world.galaxy.station.x, world.galaxy.station.y);
    ctx.fillStyle = '#2a3350';
    ctx.strokeStyle = '#9fb8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#9fb8e8';
    ctx.beginPath();
    ctx.moveTo(p.x - 30, p.y);
    ctx.lineTo(p.x - 44, p.y);
    ctx.moveTo(p.x + 30, p.y);
    ctx.lineTo(p.x + 44, p.y);
    ctx.stroke();
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('MERIDIAN STATION', p.x, p.y - 40);
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = '#ffd166';
    ctx.fillText('dock (E) to refuel & repair', p.x, p.y + 48);
  }

  function drawShip(cam, world, thrusting) {
    const ship = world.state.ship;
    const p = toScreen(cam, ship.x, ship.y);
    const a = ship.angle;
    if (thrusting) {
      const flick = 0.7 + 0.3 * Math.sin(world.time * 31);
      const flame = 22 * flick;
      const grad = ctx.createLinearGradient(
        p.x - Math.cos(a) * 14, p.y - Math.sin(a) * 14,
        p.x - Math.cos(a) * (14 + flame), p.y - Math.sin(a) * (14 + flame),
      );
      grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      grad.addColorStop(0.5, 'rgba(255, 140, 50, 0.8)');
      grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(a - 0.32) * 14, p.y - Math.sin(a - 0.32) * 14);
      ctx.lineTo(p.x - Math.cos(a) * (14 + flame), p.y - Math.sin(a) * (14 + flame));
      ctx.lineTo(p.x - Math.cos(a + 0.32) * 14, p.y - Math.sin(a + 0.32) * 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.fillStyle = '#dfe9ff';
    ctx.strokeStyle = '#5f7fc9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#59d8ff';
    ctx.beginPath();
    ctx.arc(6, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(223, 233, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, SHIP.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawParticles(cam, world) {
    for (const pt of world.state.particles) {
      const p = toScreen(cam, pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScanRing(cam, world) {
    if (world.state.scanPulse <= 0) return;
    const ship = world.state.ship;
    const p = toScreen(cam, ship.x, ship.y);
    const r = world.state.scanRadius * (1 - world.state.scanPulse);
    ctx.strokeStyle = `rgba(125, 249, 255, ${world.state.scanPulse * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawNavLine(cam, world, navWorld) {
    if (!navWorld) return;
    const ship = world.state.ship;
    const a = toScreen(cam, ship.x, ship.y);
    const b = toScreen(cam, navWorld.x, navWorld.y);
    ctx.strokeStyle = 'rgba(157, 255, 110, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9dff6e';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMinimap(world) {
    const mw = 216;
    const mh = 138;
    const x0 = VIEW.width - mw - 16;
    const y0 = VIEW.height - mh - 16;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = 'rgba(6, 12, 28, 0.78)';
    ctx.fillRect(x0, y0, mw, mh);
    ctx.strokeStyle = 'rgba(160, 200, 255, 0.5)';
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, mw, mh);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(x0 + STAR.x * sx, y0 + STAR.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const planet of world.galaxy.planets) {
      ctx.fillStyle = planet.palette[0];
      ctx.beginPath();
      ctx.arc(x0 + planet.x * sx, y0 + planet.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const anomaly of world.galaxy.anomalies) {
      if (anomaly.hidden) continue;
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath();
      ctx.arc(x0 + anomaly.x * sx, y0 + anomaly.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#9fb8e8';
    ctx.strokeRect(x0 + world.galaxy.station.x * sx - 3, y0 + world.galaxy.station.y * sy - 3, 6, 6);
    const ship = world.state.ship;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfeaff';
    ctx.font = `600 10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('MAP — VERMILION REACH', x0, y0 - 6);
  }

  function drawLog(world) {
    const x0 = 16;
    const y0 = VIEW.height - 16 - world.state.log.length * 20 - 22;
    ctx.fillStyle = 'rgba(6, 12, 28, 0.72)';
    ctx.fillRect(x0 - 8, y0 - 8, 430, world.state.log.length * 20 + 30);
    ctx.strokeStyle = 'rgba(160, 200, 255, 0.35)';
    ctx.strokeRect(x0 - 7.5, y0 - 7.5, 430, world.state.log.length * 20 + 30);
    ctx.fillStyle = '#9fb8e8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', x0, y0 + 4);
    ctx.font = `500 12px ${FONT}`;
    world.state.log.forEach((entry, i) => {
      ctx.fillStyle = entry.kind === 'danger' ? '#ff9d9d' : entry.kind === 'relic' ? '#ff9de2' : '#dfeaff';
      ctx.fillText(entry.text, x0, y0 + 24 + i * 20);
    });
  }

  function drawHud(world, time) {
    const state = world.state;
    ctx.fillStyle = 'rgba(6, 12, 28, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, 54);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `800 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('VOIDLIGHT SURVEY', 16, 22);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = '#9fb8e8';
    ctx.fillText(`Sites ${state.sitesSurveyed}/${state.sitesTotal}   ·   Time ${formatClock(state.timeLeft)}`, 16, 42);
    bar(ctx, 300, 12, 170, 15, state.ship.fuel / FUEL.max, '#ffb347', `FUEL ${Math.round(state.ship.fuel)}`);
    bar(ctx, 300, 31, 170, 15, state.ship.hull / SHIP.hull, state.ship.hull < 30 ? '#ff5d5d' : '#7ee081', `HULL ${Math.round(state.ship.hull)}`);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(`CR ${Math.floor(state.credits)}    He-3 ${state.he3}    Relics ${state.relics}    Data ${state.data}`, VIEW.width - 16, 22);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = state.scanCooldown > 0 ? '#9fb8e8' : '#7df9ff';
    ctx.fillText(state.scanCooldown > 0 ? `Scan ready in ${Math.ceil(state.scanCooldown)}s` : 'Scan ready — Space', VIEW.width - 16, 42);
    if (state.banner && state.bannerTime > 0) {
      ctx.globalAlpha = clamp(state.bannerTime, 0, 1);
      ctx.fillStyle = 'rgba(6, 12, 28, 0.85)';
      ctx.font = `700 15px ${FONT}`;
      const bw = ctx.measureText(state.banner).width + 36;
      ctx.fillRect((VIEW.width - bw) / 2, 64, bw, 34);
      ctx.strokeStyle = '#ffd166';
      ctx.strokeRect((VIEW.width - bw) / 2 + 0.5, 64.5, bw, 34);
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(state.banner, VIEW.width / 2, 86);
      ctx.globalAlpha = 1;
    }
    void time;
  }

  function formatClock(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawPrompts(world, view) {
    const state = world.state;
    ctx.textAlign = 'center';
    ctx.font = `600 14px ${FONT}`;
    if (state.docked) {
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText('Docked at Meridian Station — hold E to refuel & repair', VIEW.width / 2, VIEW.height - 176);
    } else if (view.nearSite) {
      ctx.fillStyle = '#bff6ff';
      ctx.fillText(`Hold E to survey ${view.nearSite.name} (${Math.round(view.nearSite.d)}m)`, VIEW.width / 2, VIEW.height - 176);
    }
    ctx.fillStyle = 'rgba(223, 234, 255, 0.75)';
    ctx.font = `500 12px ${FONT}`;
    // The hint sits in the free strip between the log (left) and the map (right).
    const hintX = (438 + (VIEW.width - 216 - 16)) / 2;
    ctx.fillText('W thrust · A/D turn · S brake · Space scan · E survey / dock · Click: set course · P pause · M mute', hintX, VIEW.height - 8);
  }

  function drawTitle(world) {
    const cam = cameraFor(world.state.ship);
    // Slide the map down so the station and the ship sit below the title text
    // instead of behind it.
    cam.y = Math.max(0, cam.y - 200);
    drawBackground(world, cam, world.time);
    drawStar(cam);
    for (const planet of world.galaxy.planets) drawPlanet(cam, planet, world.time);
    drawStation(cam, world);
    drawShip(cam, world, false);
    ctx.fillStyle = 'rgba(4, 8, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('VOIDLIGHT SURVEY', VIEW.width / 2, 240);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText('Chart the Vermilion Reach. Mind your fuel. Bring back wonders.', VIEW.width / 2, 282);
    ctx.fillStyle = '#bff6ff';
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('Survey 14 sites before the mission clock runs out — relics hide beyond the rim.', VIEW.width / 2, 316);
    ctx.fillStyle = '#9dff6e';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Press Space or click to launch', VIEW.width / 2, 392);
    ctx.fillStyle = 'rgba(223, 234, 255, 0.85)';
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText('W thrust · A/D turn · S brake · Space scan · E survey / dock · Click to set course', VIEW.width / 2, 440);
    if (world.best > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText(`Best survey score: ${world.best}`, VIEW.width / 2, 478);
    }
    void cam;
  }

  function drawPaused(world) {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = `500 16px ${FONT}`;
    ctx.fillStyle = '#9fb8e8';
    ctx.fillText('Press P or Esc to keep flying', VIEW.width / 2, VIEW.height / 2 + 28);
  }

  function drawOver(world) {
    const state = world.state;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const pw = 560;
    const ph = 380;
    const x0 = (VIEW.width - pw) / 2;
    const y0 = (VIEW.height - ph) / 2;
    ctx.fillStyle = 'rgba(8, 14, 34, 0.95)';
    ctx.fillRect(x0, y0, pw, ph);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 1, y0 + 1, pw - 2, ph - 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(state.complete ? 'SURVEY COMPLETE' : 'MISSION REPORT', VIEW.width / 2, y0 + 56);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`Rank: ${state.rank}`, VIEW.width / 2, y0 + 100);
    const rows = [
      ['Sites charted', `${state.sitesSurveyed} / ${state.sitesTotal}`],
      ['Survey data', `${state.data}`],
      ['Credits earned', `${Math.floor(state.credits)} CR`],
      ['Helium-3', `${state.he3}`],
      ['Relics recovered', `${state.relics}`],
      ['Final score', `${state.finalScore}`],
    ];
    ctx.font = `500 17px ${FONT}`;
    rows.forEach(([label, value], i) => {
      const y = y0 + 140 + i * 30;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fb8e8';
      ctx.fillText(label, VIEW.width / 2 - 12, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(value, VIEW.width / 2 + 12, y);
    });
    ctx.fillStyle = '#9dff6e';
    ctx.font = `700 16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Press Space to fly again', VIEW.width / 2, y0 + ph - 26);
  }

  return {
    draw(world, screen, best, view = {}) {
      const state = world.state;
      const cam = cameraFor(state.ship);
      if (screen === SCREEN_TITLE) {
        world.best = best;
        drawTitle(world);
        return;
      }
      drawBackground(world, cam, world.time);
      drawStar(cam);
      for (const rock of world.galaxy.belt) {
        const p = toScreen(cam, rock.x, rock.y);
        if (p.x < -12 || p.x > VIEW.width + 12 || p.y < -12 || p.y > VIEW.height + 12) continue;
        ctx.fillStyle = `rgba(160, 170, 190, ${rock.shade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rock.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const planet of world.galaxy.planets) drawPlanet(cam, planet, world.time);
      for (const planet of world.galaxy.planets) {
        for (const site of planet.sites) {
          drawSite(cam, planet, site, world.time, state.surveying ? { id: state.surveying, progress: state.surveyProgress } : null);
        }
      }
      for (const anomaly of world.galaxy.anomalies) {
        if (anomaly.hidden) continue;
        const p = toScreen(cam, anomaly.x, anomaly.y);
        const pulse = 0.6 + 0.4 * Math.sin(world.time * 2.4);
        ctx.strokeStyle = `rgba(255, 122, 217, ${0.5 + 0.4 * pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff9de2';
        ctx.font = `700 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(anomaly.surveyed ? '✓ ' + anomaly.name : anomaly.name, p.x, p.y - 24);
      }
      drawStation(cam, world);
      drawNavLine(cam, world, view.navWorld);
      drawScanRing(cam, world);
      drawParticles(cam, world);
      drawShip(cam, world, view.thrusting);
      drawHud(world, world.time);
      drawLog(world);
      drawMinimap(world);
      drawPrompts(world, view);
      if (screen === SCREEN_PAUSED) drawPaused(world);
      if (screen === SCREEN_OVER) drawOver(world);
    },
  };
}
