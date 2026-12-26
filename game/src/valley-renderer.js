// Valley renderer: a cinematic side-on perspective of the flooded vale.
// Terraced districts stack up both banks, the river owns the middle, and
// the flood gauge is not just a number: the waterline itself climbs the
// screen as tideCm rises, swallowing the low road house by house.

import { WORLD_WIDTH } from "./world-data.js";
import { clamp, currentDistrict, deliveryTarget } from "./tide-rules.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

function lerp(a, b, t) {
  return a + (b - a) * t;
}
function mixColor(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(
    lerp(c1[1], c2[1], t),
  )},${Math.round(lerp(c1[2], c2[2], t))})`;
}

// skyPhase 0 = dawn, 0.35 = midday, 0.7 = dusk, 1 = deep night.
export function skyPalette(phase) {
  const stops = [
    { at: 0, top: [58, 74, 140], mid: [232, 138, 96], low: [255, 205, 140], sun: [255, 214, 130] },
    { at: 0.35, top: [62, 140, 205], mid: [140, 200, 225], low: [215, 240, 235], sun: [255, 244, 190] },
    { at: 0.7, top: [52, 48, 110], mid: [196, 92, 96], low: [250, 166, 96], sun: [255, 170, 90] },
    { at: 1, top: [8, 12, 38], mid: [24, 34, 74], low: [44, 58, 96], sun: [235, 240, 255] },
  ];
  let a = stops[0];
  let b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (phase >= stops[i].at && phase <= stops[i + 1].at) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }
  const t = clamp((phase - a.at) / Math.max(0.001, b.at - a.at), 0, 1);
  return {
    top: mixColor(a.top, b.top, t),
    mid: mixColor(a.mid, b.mid, t),
    low: mixColor(a.low, b.low, t),
    sun: mixColor(a.sun, b.sun, t),
    darkness: clamp((phase - 0.62) / 0.38, 0, 1),
  };
}

export function cameraFor(state) {
  return clamp(state.player.x - VIEW_W * 0.42, 0, Math.max(0, WORLD_WIDTH - VIEW_W * 0.8));
}

function drawSky(ctx, state, camX) {
  const pal = skyPalette(state.skyPhase ?? 0.2);
  const grad = ctx.createLinearGradient(0, 0, 0, 470);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.55, pal.mid);
  grad.addColorStop(1, pal.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stars fade in with darkness; positions are fixed so the sky is stable.
  if (pal.darkness > 0.05) {
    ctx.fillStyle = `rgba(255,255,255,${0.85 * pal.darkness})`;
    for (let i = 0; i < 130; i++) {
      const x = (i * 173 + 41) % VIEW_W;
      const y = (i * 97 + 13) % 300;
      const r = (i % 3) * 0.6 + 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun or moon travels the arc of the night clock.
  const arc = state.skyPhase ?? 0.2;
  const sunX = 140 + arc * (VIEW_W - 280);
  const sunY = 300 - Math.sin(Math.min(1, arc) * Math.PI) * 210;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, pal.sun);
  glow.addColorStop(1, "rgba(255,220,150,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, pal.darkness > 0.6 ? 30 : 42, 0, Math.PI * 2);
  ctx.fill();
  if (pal.darkness > 0.6) {
    ctx.fillStyle = pal.top;
    ctx.beginPath();
    ctx.arc(sunX + 16, sunY - 8, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slow clouds, two parallax sheets.
  ctx.fillStyle = `rgba(255,255,255,${0.32 - pal.darkness * 0.18})`;
  for (let i = 0; i < 9; i++) {
    const speed = i % 2 === 0 ? 0.05 : 0.11;
    const x = ((i * 331 - camX * speed + state.timeSec * 4) % (VIEW_W + 360)) - 180;
    const y = 52 + (i % 4) * 44;
    cloud(ctx, x, y, 1 + (i % 3) * 0.35);
  }
  return pal;
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 74 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 44 * s, y + 8 * s, 48 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 48 * s, y + 7 * s, 54 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMountains(ctx, camX, pal) {
  const layers = [
    { par: 0.12, base: 392, amp: 210, color: mixColor([96, 110, 160], [18, 24, 52], pal.darkness) },
    { par: 0.24, base: 430, amp: 150, color: mixColor([70, 102, 118], [14, 26, 44], pal.darkness) },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, layer.base);
    for (let x = 0; x <= VIEW_W; x += 32) {
      const wx = x + camX * layer.par;
      const peak =
        Math.abs(Math.sin(wx * 0.0042)) * layer.amp +
        Math.sin(wx * 0.017) * 22;
      ctx.lineTo(x, layer.base - peak);
    }
    ctx.lineTo(VIEW_W, layer.base);
    ctx.closePath();
    ctx.fill();
    // Snow caps on the far layer.
    if (layer.par < 0.2) {
      ctx.fillStyle = `rgba(255,255,255,${0.75 - pal.darkness * 0.4})`;
      for (let x = 16; x <= VIEW_W; x += 32) {
        const wx = x + camX * layer.par;
        const peak = Math.abs(Math.sin(wx * 0.0042)) * layer.amp + Math.sin(wx * 0.017) * 22;
        if (peak > layer.amp * 0.78) {
          ctx.beginPath();
          ctx.moveTo(x - 15, layer.base - peak + 20);
          ctx.lineTo(x, layer.base - peak);
          ctx.lineTo(x + 15, layer.base - peak + 20);
          ctx.lineTo(x + 5, layer.base - peak + 13);
          ctx.lineTo(x - 5, layer.base - peak + 16);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }
}

// The waterline: +240 cm sits at the low road, +860 cm laps the terraces.
export function waterlineY(tideCm) {
  return clamp(614 - (tideCm - 240) * 0.345, 372, 630);
}

function drawRiver(ctx, state, pal) {
  const y = waterlineY(state.tideCm);
  const grad = ctx.createLinearGradient(0, y, 0, VIEW_H);
  grad.addColorStop(0, mixColor([64, 170, 190], [20, 60, 110], pal.darkness));
  grad.addColorStop(1, mixColor([18, 92, 130], [6, 24, 58], pal.darkness));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  ctx.lineTo(0, y);
  for (let x = 0; x <= VIEW_W; x += 24) {
    ctx.lineTo(x, y + Math.sin(x * 0.02 + state.timeSec * 2.2) * 4);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
  // Foam streaks racing down-valley.
  ctx.strokeStyle = `rgba(255,255,255,${0.5 - pal.darkness * 0.2})`;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 211 - state.timeSec * (60 + state.tideCm * 0.12)) % (VIEW_W + 120) + VIEW_W + 120) % (VIEW_W + 120) - 60;
    const yy = y + 14 + (i % 6) * 26;
    if (yy > VIEW_H - 8) continue;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + 34 + (i % 3) * 14, yy);
    ctx.stroke();
  }
  return y;
}

function house(ctx, x, groundY, w, h, hue, pal, seed) {
  ctx.fillStyle = `hsl(${hue} 42% ${34 - pal.darkness * 12}%)`;
  ctx.fillRect(x - w / 2, groundY - h, w, h);
  ctx.fillStyle = `hsl(${(hue + 24) % 360} 55% ${26 - pal.darkness * 8}%)`;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 6, groundY - h);
  ctx.lineTo(x, groundY - h - h * 0.42);
  ctx.lineTo(x + w / 2 + 6, groundY - h);
  ctx.closePath();
  ctx.fill();
  const lit = pal.darkness > 0.25 || seed % 3 === 0;
  ctx.fillStyle = lit ? "rgba(255,206,110,0.95)" : "rgba(210,235,245,0.8)";
  const cols = Math.max(1, Math.floor(w / 20));
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < Math.max(1, Math.floor(h / 26)); r++) {
      if ((seed + c * 3 + r * 7) % 4 === 0) continue;
      ctx.fillRect(x - w / 2 + 7 + c * 20, groundY - h + 9 + r * 24, 9, 12);
    }
  }
}

function drawDistricts(ctx, world, state, camX, pal, waterY) {
  // North bank terraces (far side, smaller, above the river).
  for (const district of world.districts) {
    const sx = district.x - camX * 0.82 - 60;
    if (sx < -340 || sx > VIEW_W + 340) continue;
    const terraceY = 452 - district.terraceCm * 0.16;
    ctx.fillStyle = mixColor([74, 128, 84], [16, 36, 34], pal.darkness);
    ctx.beginPath();
    ctx.moveTo(sx - 240, 470);
    ctx.lineTo(sx - 190, terraceY + 30);
    ctx.lineTo(sx + 190, terraceY + 30);
    ctx.lineTo(sx + 240, 470);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const hx = sx - 150 + i * 74 + ((district.id * 17 + i * 29) % 18);
      const hh = 36 + ((district.id * 31 + i * 43) % 42);
      house(ctx, hx, terraceY + 34, 38, hh, district.hue, pal, district.id * 7 + i);
    }
    // District name carved on the terrace wall, only near the player.
    if (Math.abs(district.x - state.player.x) > 560) continue;
    ctx.font = "700 17px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10,24,30,0.55)";
    const label = district.name.toUpperCase();
    const w = ctx.measureText(label).width + 22;
    ctx.fillRect(sx - w / 2, terraceY + 40, w, 24);
    ctx.fillStyle = "#ffe9b8";
    ctx.fillText(label, sx, terraceY + 57);
  }

  // South bank foreground street the player actually travels.
  const streetY = 648;
  ctx.fillStyle = mixColor([96, 140, 88], [18, 42, 38], pal.darkness);
  ctx.fillRect(0, streetY - 26, VIEW_W, VIEW_H - streetY + 26);
  ctx.fillStyle = mixColor([150, 118, 82], [52, 44, 40], pal.darkness);
  ctx.fillRect(0, streetY, VIEW_W, 46);
  ctx.strokeStyle = "rgba(255,240,200,0.55)";
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 22]);
  ctx.lineDashOffset = camX % 48;
  ctx.beginPath();
  ctx.moveTo(0, streetY + 23);
  ctx.lineTo(VIEW_W, streetY + 23);
  ctx.stroke();
  ctx.setLineDash([]);
  // Drowned low road: when the waterline passes the street, show it under.
  if (waterY < streetY + 40) {
    ctx.fillStyle = "rgba(30,110,150,0.35)";
    ctx.fillRect(0, Math.max(waterY, streetY - 10), VIEW_W, VIEW_H);
  }
  // Foreground houses of the nearest districts, big and readable.
  for (const district of world.districts) {
    const sx = district.x - camX;
    if (sx < -420 || sx > VIEW_W + 420) continue;
    for (let i = 0; i < 4; i++) {
      const hx = sx - 210 + i * 138 + ((district.id * 13 + i * 37) % 30);
      if (Math.abs(hx - (state.player.x - camX)) < 300) continue;
      house(ctx, hx, streetY + 6, 62, 58 + ((district.id * 19 + i * 41) % 40), district.hue, pal, district.id * 11 + i * 3);
    }
  }
}

function drawLandmark(ctx, landmark, sx, groundY, scale, pal, isTarget, timeSec) {
  const h = landmark.height * scale;
  ctx.save();
  ctx.translate(sx, groundY);
  if (isTarget) {
    const beam = ctx.createLinearGradient(0, -h - 190, 0, 0);
    beam.addColorStop(0, "rgba(255,214,90,0)");
    beam.addColorStop(1, "rgba(255,214,90,0.5)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-16 * scale, 0);
    ctx.lineTo(-4 * scale, -h - 190);
    ctx.lineTo(4 * scale, -h - 190);
    ctx.lineTo(16 * scale, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffd65a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 2, 44 * scale + Math.sin(timeSec * 4) * 5, 11 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (landmark.icon === "tower") {
    ctx.fillStyle = mixColor([238, 226, 200], [90, 92, 120], pal.darkness);
    ctx.beginPath();
    ctx.moveTo(-17 * scale, 0);
    ctx.lineTo(-11 * scale, -h);
    ctx.lineTo(11 * scale, -h);
    ctx.lineTo(17 * scale, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c8433c";
    ctx.fillRect(-14 * scale, -h * 0.62, 28 * scale, h * 0.16);
    ctx.fillRect(-15 * scale, -h * 0.3, 30 * scale, h * 0.16);
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(0, -h - 12 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a2e2a";
    ctx.beginPath();
    ctx.moveTo(-18 * scale, -h - 20 * scale);
    ctx.lineTo(0, -h - 48 * scale);
    ctx.lineTo(18 * scale, -h - 20 * scale);
    ctx.closePath();
    ctx.fill();
  } else if (landmark.icon === "hall") {
    ctx.fillStyle = mixColor([226, 178, 110], [96, 74, 70], pal.darkness);
    ctx.fillRect(-52 * scale, -h * 0.55, 104 * scale, h * 0.55);
    ctx.fillStyle = "#8a4b2d";
    ctx.beginPath();
    ctx.moveTo(-62 * scale, -h * 0.55);
    ctx.lineTo(0, -h);
    ctx.lineTo(62 * scale, -h * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,214,120,0.95)";
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 20 * scale - 6 * scale, -h * 0.42, 12 * scale, 22 * scale);
    // Market awnings.
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#c8433c" : "#2e7d6b";
      ctx.beginPath();
      ctx.moveTo(i * 22 * scale - 12 * scale, -h * 0.18);
      ctx.lineTo(i * 22 * scale + 12 * scale, -h * 0.18);
      ctx.lineTo(i * 22 * scale + 8 * scale, -h * 0.05);
      ctx.lineTo(i * 22 * scale - 8 * scale, -h * 0.05);
      ctx.closePath();
      ctx.fill();
    }
  } else if (landmark.icon === "shrine") {
    ctx.fillStyle = mixColor([120, 170, 165], [40, 70, 80], pal.darkness);
    ctx.fillRect(-30 * scale, -h * 0.7, 12 * scale, h * 0.7);
    ctx.fillRect(18 * scale, -h * 0.7, 12 * scale, h * 0.7);
    ctx.fillStyle = "#1f6f6b";
    ctx.fillRect(-44 * scale, -h * 0.82, 88 * scale, 12 * scale);
    ctx.beginPath();
    ctx.moveTo(-52 * scale, -h * 0.82);
    ctx.lineTo(0, -h * 1.12);
    ctx.lineTo(52 * scale, -h * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(0, -h * 0.45, 12 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,226,122,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.45, 20 * scale + Math.sin(timeSec * 3) * 3, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Courier depot: big doors, stacked parcels, a bell.
    ctx.fillStyle = mixColor([170, 120, 84], [74, 60, 62], pal.darkness);
    ctx.fillRect(-48 * scale, -h * 0.62, 96 * scale, h * 0.62);
    ctx.fillStyle = "#5d4030";
    ctx.beginPath();
    ctx.moveTo(-56 * scale, -h * 0.62);
    ctx.lineTo(0, -h * 0.95);
    ctx.lineTo(56 * scale, -h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3c2a20";
    ctx.fillRect(-24 * scale, -h * 0.44, 48 * scale, h * 0.44);
    ctx.fillStyle = "#d9a45b";
    ctx.fillRect(28 * scale, -26 * scale, 24 * scale, 24 * scale);
    ctx.fillRect(34 * scale, -48 * scale, 19 * scale, 19 * scale);
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(0, -h * 0.78, 9 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBridges(ctx, world, state, camX, pal, waterY) {
  for (const bridge of world.bridges) {
    const sx = bridge.x - camX;
    if (sx < -330 || sx > VIEW_W + 330) continue;
    const lift = bridge.raised ? 86 : 0;
    const deckY = 512 - lift;
    // Towers on both banks.
    for (const tx of [sx - 150, sx + 150]) {
      ctx.fillStyle = mixColor([128, 112, 96], [44, 48, 66], pal.darkness);
      ctx.fillRect(tx - 17, 330, 34, 330);
      ctx.fillStyle = "#8a4b2d";
      ctx.beginPath();
      ctx.moveTo(tx - 26, 330);
      ctx.lineTo(tx, 292);
      ctx.lineTo(tx + 26, 330);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffe27a";
      ctx.beginPath();
      ctx.arc(tx, 356, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Suspension cables sagging to the deck.
    ctx.strokeStyle = bridge.raised ? "#ffd65a" : "rgba(240,230,210,0.85)";
    ctx.lineWidth = bridge.raised ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(sx - 150, 336);
    ctx.quadraticCurveTo(sx, deckY + 46, sx + 150, 336);
    ctx.stroke();
    for (let i = -5; i <= 5; i++) {
      const x = sx + i * 27;
      const cableY = deckY + 46 - Math.abs(i) * 12;
      ctx.beginPath();
      ctx.moveTo(x, cableY);
      ctx.lineTo(x, deckY);
      ctx.stroke();
    }
    // Deck with plank stripes and lanterns.
    ctx.fillStyle = bridge.raised ? "#a96a38" : "#7d5a3c";
    ctx.fillRect(sx - 168, deckY, 336, 15);
    ctx.fillStyle = "rgba(60,36,20,0.5)";
    for (let x = sx - 168; x < sx + 168; x += 24) ctx.fillRect(x, deckY, 3, 15);
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = "#ffe27a";
      ctx.beginPath();
      ctx.arc(sx + i * 46, deckY - 12, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bridge.raised) {
      ctx.font = "800 19px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd65a";
      ctx.fillText("BRIDGE RAISED — HIGH ROAD OPEN", sx, deckY - 30);
    }
    // Sluice jets while the gate is open.
    if (state.timeSec < bridge.sluiceOpenUntil) {
      ctx.strokeStyle = "rgba(220,245,255,0.85)";
      ctx.lineWidth = 5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 34, 540);
        ctx.quadraticCurveTo(sx + i * 34 + 30, 590, sx + i * 34 + 84, waterY + 40);
        ctx.stroke();
      }
      ctx.font = "800 19px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#bfeaff";
      ctx.fillText("SLUICE OPEN — VALLEY DRAINING", sx, 300);
    }
    if (Math.abs(bridge.x - state.player.x) < 420) {
      ctx.font = "700 16px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,244,214,0.92)";
      ctx.fillText(bridge.name, sx, 282);
    }
  }
}

function drawKeeper(ctx, keeper, sx, groundY, scale, pal, isActive, timeSec) {
  const bob = Math.sin(timeSec * 2.4 + keeper.id) * 2;
  ctx.save();
  ctx.translate(sx, groundY + bob);
  ctx.scale(scale, scale);
  ctx.fillStyle = `hsl(${(keeper.id * 47) % 360} 55% ${38 - pal.darkness * 10}%)`;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.lineTo(-8, -44);
  ctx.lineTo(8, -44);
  ctx.lineTo(13, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f0c297";
  ctx.beginPath();
  ctx.arc(0, -54, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33414e";
  ctx.fillRect(-13, -66, 26, 6);
  ctx.fillRect(-8, -76, 16, 11);
  // Keeper's lantern on a pole.
  ctx.strokeStyle = "#4a3520";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(12, -40);
  ctx.lineTo(24, -66);
  ctx.stroke();
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath();
  ctx.arc(26, -62, 6.5, 0, Math.PI * 2);
  ctx.fill();
  if (isActive) {
    ctx.fillStyle = "#ffd65a";
    ctx.beginPath();
    ctx.moveTo(0, -96 + Math.sin(timeSec * 5) * 4);
    ctx.lineTo(-9, -110 + Math.sin(timeSec * 5) * 4);
    ctx.lineTo(9, -110 + Math.sin(timeSec * 5) * 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawVehicleShape(ctx, vehicle, x, y, scale, facing, timeSec, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);
  const wheel = (wx, wy, r) => {
    ctx.fillStyle = "#2b2118";
    ctx.beginPath();
    ctx.arc(wx, wy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c9a86a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(wx - r, wy);
    ctx.lineTo(wx + r, wy);
    ctx.moveTo(wx, wy - r);
    ctx.lineTo(wx, wy + r);
    ctx.stroke();
  };
  if (vehicle.mode === "air" && vehicle.name.includes("Balloon")) {
    const sway = Math.sin(timeSec * 1.3) * 4;
    ctx.translate(sway, Math.sin(timeSec * 1.7) * 5);
    const grad = ctx.createLinearGradient(-58, -170, 58, -60);
    grad.addColorStop(0, "#e4572e");
    grad.addColorStop(0.5, "#f2a541");
    grad.addColorStop(1, "#c8433c");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -122, 58, 64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,40,20,0.55)";
    ctx.lineWidth = 3;
    for (const off of [-34, 0, 34]) {
      ctx.beginPath();
      ctx.ellipse(off * 0.4, -122, Math.abs(58 - Math.abs(off)), 64, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#5d4030";
    ctx.beginPath();
    ctx.moveTo(-34, -74);
    ctx.lineTo(-20, -30);
    ctx.moveTo(34, -74);
    ctx.lineTo(20, -30);
    ctx.stroke();
    ctx.fillStyle = "#8a5a33";
    ctx.fillRect(-24, -32, 48, 30);
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(0, -44, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (vehicle.mode === "air") {
    // Moth glider: big veined wings, courier slung beneath.
    const flap = Math.sin(timeSec * 5.2) * 13;
    for (const side of [-1, 1]) {
      ctx.fillStyle = "rgba(246,205,120,0.92)";
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.quadraticCurveTo(side * 88, -118 - flap, side * 128, -64 - flap);
      ctx.quadraticCurveTo(side * 70, -34, 0, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(140,84,30,0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -50);
      ctx.lineTo(side * 118, -70 - flap);
      ctx.moveTo(0, -46);
      ctx.lineTo(side * 84, -44);
      ctx.stroke();
      ctx.fillStyle = "#8a4b8f";
      ctx.beginPath();
      ctx.arc(side * 92, -74 - flap, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#6b4a2f";
    ctx.beginPath();
    ctx.ellipse(0, -42, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (vehicle.mode === "water") {
    ctx.fillStyle = vehicle.name.includes("Skiff") ? "#1f6f6b" : "#8a5a33";
    ctx.beginPath();
    ctx.moveTo(-74, -16);
    ctx.lineTo(74, -16);
    ctx.lineTo(50, 12);
    ctx.lineTo(-50, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#5d4030";
    ctx.fillRect(-74, -24, 148, 9);
    ctx.strokeStyle = "#4a3520";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(0, -104);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,244,214,0.95)";
    ctx.beginPath();
    ctx.moveTo(3, -102);
    ctx.lineTo(3, -30);
    ctx.lineTo(52, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c8433c";
    ctx.beginPath();
    ctx.moveTo(0, -104);
    ctx.lineTo(30, -96);
    ctx.lineTo(0, -88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(-58, -34, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (vehicle.mode === "rail") {
    const body = vehicle.name.includes("Cable") ? "#7a4b8f" : "#b03a32";
    ctx.fillStyle = body;
    ctx.fillRect(-72, -78, 144, 58);
    ctx.fillStyle = "#33414e";
    ctx.fillRect(-78, -90, 156, 14);
    ctx.fillStyle = "rgba(255,226,140,0.96)";
    for (let i = 0; i < 5; i++) ctx.fillRect(-60 + i * 28, -68, 19, 26);
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(0, -102, 11, 0, Math.PI * 2);
    ctx.fill();
    wheel(-46, -12, 15);
    wheel(46, -12, 15);
    if (vehicle.name.includes("Cable")) {
      ctx.strokeStyle = "#222";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-190, -150);
      ctx.lineTo(190, -150);
      ctx.moveTo(0, -90);
      ctx.lineTo(0, -150);
      ctx.stroke();
    }
  } else {
    // Road: reed cart or mule train.
    ctx.fillStyle = "#9a6a38";
    ctx.fillRect(-58, -52, 104, 34);
    ctx.fillStyle = "#c9a86a";
    for (let i = 0; i < 4; i++) ctx.fillRect(-52 + i * 26, -52, 4, 34);
    ctx.fillStyle = "#d9a45b";
    ctx.fillRect(-40, -78, 34, 26);
    ctx.fillRect(-2, -72, 28, 20);
    wheel(-36, -12, 17);
    wheel(34, -12, 17);
    // The mule, ears up, unimpressed by weather.
    ctx.fillStyle = "#8d7d6b";
    ctx.beginPath();
    ctx.ellipse(84, -44, 30, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(112, -62, 15, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8d7d6b";
    ctx.lineWidth = 6;
    for (const lx of [66, 78, 94, 104]) {
      ctx.beginPath();
      ctx.moveTo(lx, -32);
      ctx.lineTo(lx + Math.sin(timeSec * 7 + lx) * 5, -2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(104, -72);
    ctx.lineTo(98, -92);
    ctx.moveTo(112, -74);
    ctx.lineTo(112, -94);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, state, camX, pal) {
  const px = state.player.x - camX;
  const laneT = (state.player.lanePos + 1) / 2; // 0 far bank, 1 near street
  const groundY = lerp(520, 668, laneT);
  const scale = lerp(0.72, 1.18, laneT);
  const vehicle = state.vehicleId === null ? null : state.vehicleRef;
  // Gold ring and glow so the courier is never lost in the vale.
  const ringGlow = ctx.createRadialGradient(px, groundY - 60, 6, px, groundY - 60, 150);
  ringGlow.addColorStop(0, "rgba(255,214,90,0.34)");
  ringGlow.addColorStop(1, "rgba(255,214,90,0)");
  ctx.fillStyle = ringGlow;
  ctx.fillRect(px - 155, groundY - 215, 310, 310);
  ctx.strokeStyle = "#ffd65a";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(px, groundY + 6, 86, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (vehicle) {
    const lift = vehicle.mode === "air" ? 120 : vehicle.mode === "water" ? 26 : 0;
    drawVehicleShape(ctx, vehicle, px, groundY - lift, scale * 1.32, state.player.facing, state.timeSec, pal);
    // Courier riding: head and satchel above the vehicle body.
    const riderY = groundY - lift - (vehicle.mode === "air" ? 58 : 112) * scale;
    drawCourier(ctx, px, riderY, scale * 0.92, state, pal, true);
  } else {
    drawCourier(ctx, px, groundY, scale, state, pal, false);
  }
  if (state.splash > 0.05) {
    ctx.strokeStyle = `rgba(220,245,255,${state.splash})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(px, groundY);
      ctx.lineTo(px + Math.cos(a) * 46, groundY - Math.sin(a) * 30 * state.splash);
      ctx.stroke();
    }
  }
  return { px, groundY };
}

function drawCourier(ctx, x, groundY, scale, state, pal, riding) {
  const run = Math.abs(state.player.speedNow) > 10 && !riding;
  const swing = run ? Math.sin(state.player.bob * 2.2) * 15 : 0;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale * state.player.facing, scale);
  if (!riding) {
    ctx.strokeStyle = "#33414e";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(swing, 0);
    ctx.moveTo(0, -34);
    ctx.lineTo(-swing, 0);
    ctx.stroke();
  }
  // Coat, scarf streaming, satchel with the cargo.
  ctx.fillStyle = "#c8433c";
  ctx.beginPath();
  ctx.moveTo(-12, -34);
  ctx.lineTo(-9, -72);
  ctx.lineTo(11, -72);
  ctx.lineTo(14, -34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f2a541";
  ctx.beginPath();
  ctx.moveTo(-6, -70);
  ctx.quadraticCurveTo(-34, -66 + Math.sin(state.timeSec * 6) * 4, -44, -52);
  ctx.quadraticCurveTo(-24, -56, -4, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-20, -52, 20, 17);
  if (state.carrying !== null) {
    ctx.fillStyle = "#ffe27a";
    ctx.fillRect(-17, -58, 14, 8);
  }
  ctx.strokeStyle = "#c8433c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(6, -66);
  ctx.lineTo(20, -46 + (run ? -swing * 0.5 : 0));
  ctx.stroke();
  ctx.fillStyle = "#f0c297";
  ctx.beginPath();
  ctx.arc(2, -84, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1f6f6b";
  ctx.fillRect(-11, -96, 27, 7);
  ctx.fillRect(-6, -106, 17, 11);
  ctx.restore();
}

function drawRoute(ctx, world, state, camX, playerScreen) {
  const target = deliveryTarget(world, state);
  if (!target) return;
  const tx = target.x - camX;
  const ty = target.lane < 0 ? 486 : 640;
  ctx.save();
  ctx.strokeStyle = "rgba(255,214,90,0.9)";
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.lineDashOffset = -state.timeSec * 60;
  ctx.beginPath();
  ctx.moveTo(playerScreen.px, playerScreen.groundY - 10);
  ctx.quadraticCurveTo(
    (playerScreen.px + tx) / 2,
    Math.min(playerScreen.groundY, ty) - 90,
    clamp(tx, -40, VIEW_W + 40),
    ty,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  // Off-screen arrow so the route is never lost.
  if (tx < 30 || tx > VIEW_W - 30) {
    const ax = clamp(tx, 46, VIEW_W - 46);
    const dir = tx < VIEW_W / 2 ? -1 : 1;
    ctx.fillStyle = "#ffd65a";
    ctx.beginPath();
    ctx.moveTo(ax + dir * 26, 392);
    ctx.lineTo(ax - dir * 14, 372);
    ctx.lineTo(ax - dir * 14, 412);
    ctx.closePath();
    ctx.fill();
    const metres = Math.round(Math.abs(target.x - state.player.x) / 10);
    ctx.font = "800 22px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`${metres} m`, ax, 442);
  }
  ctx.restore();
}

function drawWeather(ctx, state, pal) {
  const storm = clamp((state.tideCm - 560) / 320, 0, 1);
  if (storm <= 0.03) return;
  ctx.strokeStyle = `rgba(200,225,245,${0.25 + storm * 0.4})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 90 * storm; i++) {
    const x = (i * 149 + state.timeSec * 520) % (VIEW_W + 80) - 40;
    const y = (i * 211 + state.timeSec * 780) % VIEW_H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 26);
    ctx.stroke();
  }
  if (storm > 0.72 && Math.sin(state.timeSec * 0.9) > 0.985) {
    ctx.fillStyle = "rgba(255,255,230,0.35)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawForeground(ctx, state, camX, pal) {
  // Reeds and lantern posts along the near bank frame the shot.
  for (let i = 0; i < 34; i++) {
    const x = ((i * 173 - camX * 1.12) % (VIEW_W + 120) + VIEW_W + 120) % (VIEW_W + 120) - 60;
    const h = 34 + (i % 5) * 11;
    ctx.strokeStyle = mixColor([52, 110, 66], [14, 40, 36], pal.darkness);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, VIEW_H);
    ctx.quadraticCurveTo(x + Math.sin(state.timeSec * 2 + i) * 6, VIEW_H - h * 0.6, x + 8, VIEW_H - h);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = ((i * 389 + 120 - camX) % (VIEW_W + 200) + VIEW_W + 200) % (VIEW_W + 200) - 100;
    ctx.fillStyle = "#33414e";
    ctx.fillRect(x - 3, 586, 6, 92);
    const glow = ctx.createRadialGradient(x, 576, 2, x, 576, 44);
    glow.addColorStop(0, "rgba(255,214,110,0.85)");
    glow.addColorStop(1, "rgba(255,214,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 46, 530, 92, 92);
    ctx.fillStyle = "#ffe27a";
    ctx.beginPath();
    ctx.arc(x, 576, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawValley(ctx, world, state) {
  const camX = cameraFor(state);
  state.vehicleRef =
    state.vehicleId === null ? null : world.vehicles[state.vehicleId];
  const pal = drawSky(ctx, state, camX);
  drawMountains(ctx, camX, pal);
  drawDistricts(ctx, world, state, camX, pal, waterlineY(state.tideCm));
  const waterY = drawRiver(ctx, state, pal);
  drawBridges(ctx, world, state, camX, pal, waterY);

  const target = deliveryTarget(world, state);
  // Far-bank landmarks first, then near-bank, so depth reads correctly.
  const sorted = [...world.landmarks].sort((a, b) => a.lane - b.lane);
  for (const landmark of sorted) {
    const sx = landmark.x - camX;
    if (sx < -180 || sx > VIEW_W + 180) continue;
    const groundY = landmark.lane < 0 ? 492 : 640;
    const scale = landmark.lane < 0 ? 0.78 : 1.05;
    drawLandmark(ctx, landmark, sx, groundY, scale, pal, target && target.id === landmark.id, state.timeSec);
    if (Math.abs(landmark.x - state.player.x) < 300 || (target && target.id === landmark.id)) {
      ctx.font = "700 16px Georgia, serif";
      ctx.textAlign = "center";
      const label = landmark.name;
      const w = ctx.measureText(label).width + 18;
      const ly = groundY - landmark.height * scale - 58;
      ctx.fillStyle = "rgba(10,24,30,0.62)";
      ctx.fillRect(sx - w / 2, ly - 19, w, 26);
      ctx.fillStyle = target && target.id === landmark.id ? "#ffd65a" : "#fff4d6";
      ctx.fillText(label, sx, ly);
    }
  }

  const job = world.deliveries[state.activeDeliveryId];
  for (const keeper of world.keepers) {
    const sx = keeper.x - camX;
    if (sx < -80 || sx > VIEW_W + 80) continue;
    const groundY = keeper.lane < 0 ? 500 : 646;
    drawKeeper(ctx, keeper, sx, groundY, keeper.lane < 0 ? 0.8 : 1.02, pal, job && job.keeperId === keeper.id, state.timeSec);
  }

  // Parked vehicles wait at their home districts, name plates on.
  for (const vehicle of world.vehicles) {
    if (vehicle.id === state.vehicleId) continue;
    const sx = vehicle.x - camX;
    if (sx < -190 || sx > VIEW_W + 190) continue;
    const groundY = vehicle.lane < 0 ? 512 : 652;
    const lift = vehicle.mode === "air" ? 74 : vehicle.mode === "water" ? 20 : 0;
    drawVehicleShape(ctx, vehicle, sx, groundY - lift, vehicle.lane < 0 ? 0.72 : 0.94, 1, state.timeSec, pal);
    ctx.font = "700 15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,244,214,0.95)";
    ctx.fillText(vehicle.name, sx, groundY + 22);
  }

  const playerScreen = drawPlayer(ctx, state, camX, pal);
  drawRoute(ctx, world, state, camX, playerScreen);
  drawWeather(ctx, state, pal);
  drawForeground(ctx, state, camX, pal);

  // Vignette to hold the cinematic frame.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 340, VIEW_W / 2, VIEW_H / 2, 820);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,10,18,0.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  return { camX, pal, district: currentDistrict(world, state.player.x) };
}
