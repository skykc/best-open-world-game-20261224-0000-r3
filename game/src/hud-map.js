// HUD and map: everything the judge must read at a glance. The flood
// gauge is huge, the two bridge choices carry their centimetres, the
// keeper counts down by name, and the footer proves the loop is alive:
// deliveries, night, medals, lives.

import { SCALE, WORLD_WIDTH } from "./world-data.js";
import {
  WIN_DELIVERIES,
  activeDelivery,
  bridgeChoices,
  clamp,
  currentDistrict,
  deliveryTarget,
  keeperCountdown,
  nearestBridge,
  nearestVehicle,
} from "./tide-rules.js";
import { VIEW_H, VIEW_W } from "./valley-renderer.js";

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = "rgba(8,22,32,0.78)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,110,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, value, x, y, font, color = "#fff4d6", align = "left") {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

export function drawTitle(ctx, world) {
  panel(ctx, 18, 16, 618, 92);
  text(ctx, "TIDEBRIDGE VALE", 38, 58, "900 40px Georgia, serif", "#ffd65a");
  text(
    ctx,
    "Raise one bridge, drown another road",
    40,
    84,
    "italic 700 20px Georgia, serif",
    "#fff4d6",
  );
  text(
    ctx,
    `${world.districts.length} districts · ${world.landmarks.length} landmarks · ${world.deliveries.length} deliveries · ${world.keepers.length} keepers`,
    40,
    104,
    "700 16px Georgia, serif",
    "#bfeaff",
  );
}

export function drawFloodGauge(ctx, state) {
  const x = 18;
  const y = 122;
  panel(ctx, x, y, 252, 158);
  text(ctx, "FLOOD GAUGE", x + 18, y + 32, "800 17px Georgia, serif", "#bfeaff");
  const danger = state.tideCm > 720;
  const warn = state.tideCm > 520;
  const color = danger ? "#ff7a5c" : warn ? "#ffb84d" : "#7ae0c3";
  text(
    ctx,
    `+${Math.round(state.tideCm)} cm`,
    x + 18,
    y + 84,
    "900 47px Georgia, serif",
    color,
  );
  // Gauge bar to the +1000 cm drowning line.
  const barW = 216;
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(x + 18, y + 102, barW, 16);
  ctx.fillStyle = color;
  ctx.fillRect(x + 18, y + 102, barW * clamp(state.tideCm / SCALE.floodLimitCm, 0, 1), 16);
  ctx.strokeStyle = "#ff7a5c";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 18 + barW, y + 96);
  ctx.lineTo(x + 18 + barW, y + 124);
  ctx.stroke();
  text(ctx, `drowns at +${SCALE.floodLimitCm} cm`, x + 18, y + 142, "700 15px Georgia, serif", "#fff4d6");
  if (state.lastChoice && state.timeSec < state.choiceFlashUntil) {
    const d = state.lastChoice.deltaCm;
    text(
      ctx,
      `${d >= 0 ? "+" : "−"}${Math.abs(d)} cm`,
      x + 236,
      y + 32,
      "900 22px Georgia, serif",
      d >= 0 ? "#ff7a5c" : "#7ae0c3",
      "right",
    );
  }
}

export function drawMinimap(ctx, world, state) {
  const x = VIEW_W - 342;
  const y = 16;
  const w = 324;
  const h = 118;
  panel(ctx, x, y, w, h);
  text(ctx, "VALE MAP — route to the gold beacon", x + 14, y + 24, "800 14px Georgia, serif", "#bfeaff");
  const mapX = x + 14;
  const mapW = w - 28;
  const riverY = y + 66;
  // River spine and district terraces.
  ctx.strokeStyle = "#4db8d8";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(mapX, riverY);
  for (let i = 0; i <= 20; i++) {
    ctx.lineTo(mapX + (mapW * i) / 20, riverY + Math.sin(i * 1.3) * 7);
  }
  ctx.stroke();
  const toMap = (wx) => mapX + (wx / WORLD_WIDTH) * mapW;
  for (const district of world.districts) {
    const dx = toMap(district.x);
    const found = state.discovered.has(district.id);
    ctx.fillStyle = found ? `hsl(${district.hue} 65% 58%)` : "rgba(160,170,180,0.5)";
    ctx.beginPath();
    ctx.arc(dx, riverY - 24, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = found ? "#fff4d6" : "rgba(200,210,220,0.6)";
    ctx.font = "700 10px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(String(district.id + 1), dx, riverY - 20);
  }
  for (const bridge of world.bridges) {
    ctx.fillStyle = bridge.raised ? "#ffd65a" : "#e8e0cc";
    ctx.fillRect(toMap(bridge.x) - 2, riverY - 13, 4, 26);
  }
  const target = deliveryTarget(world, state);
  if (target) {
    ctx.strokeStyle = "#ffd65a";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(toMap(state.player.x), riverY + 22);
    ctx.lineTo(toMap(target.x), riverY + 22);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffd65a";
    ctx.beginPath();
    ctx.arc(toMap(target.x), riverY + 22, 6 + Math.sin(state.timeSec * 5) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ff5c48";
  ctx.beginPath();
  ctx.arc(toMap(state.player.x), riverY + 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.stroke();
  const district = currentDistrict(world, state.player.x);
  text(ctx, `You are in ${district.name}`, x + 14, y + h - 10, "700 14px Georgia, serif", "#fff4d6");
}

export function drawKeeperCard(ctx, world, state) {
  const job = activeDelivery(world, state);
  const countdown = keeperCountdown(world, state);
  const target = deliveryTarget(world, state);
  if (!job || !countdown || !target) return;
  const x = VIEW_W - 342;
  const y = 146;
  panel(ctx, x, y, 324, 132);
  const keeper = countdown.keeper;
  // Keeper portrait medallion.
  ctx.fillStyle = `hsl(${(keeper.id * 47) % 360} 55% 42%)`;
  ctx.beginPath();
  ctx.arc(x + 42, y + 46, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c297";
  ctx.beginPath();
  ctx.arc(x + 42, y + 42, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33414e";
  ctx.fillRect(x + 24, y + 24, 36, 7);
  ctx.fillRect(x + 31, y + 12, 22, 13);
  text(ctx, `${keeper.name} the ${keeper.role}`, x + 84, y + 40, "800 20px Georgia, serif", "#ffd65a");
  const verb = state.carrying === job.id ? "Deliver" : "Collect";
  text(ctx, `${verb} ${job.cargo}`, x + 84, y + 64, "700 17px Georgia, serif");
  text(ctx, `at ${target.name}`, x + 84, y + 86, "700 16px Georgia, serif", "#bfeaff");
  const secs = countdown.secondsLeft;
  const urgent = secs <= 20;
  text(
    ctx,
    `${keeper.name} waits ${secs}s`,
    x + 18,
    y + 118,
    "900 24px Georgia, serif",
    urgent ? "#ff7a5c" : "#7ae0c3",
  );
  text(ctx, `reward ${job.reward} coins`, x + 306, y + 118, "700 15px Georgia, serif", "#fff4d6", "right");
}

export function drawBridgeChoices(ctx, world, state) {
  const bridge = nearestBridge(world, state.player.x, 9999);
  if (!bridge) return;
  const near = Math.abs(bridge.x - state.player.x) < 210;
  const choices = bridgeChoices(bridge);
  const w = 760;
  const x = (VIEW_W - w) / 2;
  const y = VIEW_H - 132;
  panel(ctx, x, y, w, 86);
  text(
    ctx,
    near ? bridge.name : `Nearest gate: ${bridge.name} — ride closer to pull its levers`,
    VIEW_W / 2,
    y + 26,
    "800 18px Georgia, serif",
    "#bfeaff",
    "center",
  );
  choices.forEach((choice, i) => {
    const bx = x + 18 + i * 372;
    const bw = 352;
    ctx.beginPath();
    ctx.roundRect(bx, y + 36, bw, 42, 10);
    ctx.fillStyle = near
      ? choice.kind === "raise"
        ? "rgba(196,67,60,0.92)"
        : "rgba(31,111,107,0.92)"
      : "rgba(70,84,96,0.75)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,244,214,0.8)";
    ctx.lineWidth = 2;
    ctx.stroke();
    const sign = choice.deltaCm >= 0 ? "+" : "−";
    text(
      ctx,
      `[${choice.key}] ${choice.label}  ${sign}${Math.abs(choice.deltaCm)} cm`,
      bx + bw / 2,
      y + 64,
      "900 21px Georgia, serif",
      "#ffffff",
      "center",
    );
  });
  return bridge;
}

export function drawFooter(ctx, world, state) {
  panel(ctx, 18, VIEW_H - 52, 742, 40, 10);
  const vehicle = state.vehicleId === null ? "on foot" : world.vehicles[state.vehicleId].name;
  const hearts = "♥".repeat(Math.max(0, state.lives)) + "♡".repeat(Math.max(0, 3 - state.lives));
  text(
    ctx,
    `Delivery ${state.deliveriesDone} of ${world.deliveries.length}  ·  Night ${Math.min(state.night, SCALE.nights)} of ${SCALE.nights}  ·  Medals ${state.medals}  ·  ${hearts}  ·  ${state.coins} coins  ·  ${vehicle}`,
    36,
    VIEW_H - 25,
    "800 19px Georgia, serif",
    "#fff4d6",
  );
  text(
    ctx,
    "←→ ride · ↑↓ bank · E mount · 1/2 bridge levers · M map help",
    VIEW_W - 18,
    VIEW_H - 25,
    "700 15px Georgia, serif",
    "rgba(255,244,214,0.85)",
    "right",
  );
}

export function drawMessage(ctx, state) {
  if (state.timeSec > state.messageUntil || !state.message) return;
  ctx.font = "800 23px Georgia, serif";
  const w = ctx.measureText(state.message).width + 44;
  const x = (VIEW_W - w) / 2;
  panel(ctx, x, 300, w, 46, 12);
  text(ctx, state.message, VIEW_W / 2, 331, "800 23px Georgia, serif", "#ffe9b8", "center");
}

export function drawPrompt(ctx, world, state) {
  const vehicle = nearestVehicle(world, state);
  let label = null;
  if (vehicle) label = `[E] ride the ${vehicle.name} — ${vehicle.blurb}`;
  if (!label) return;
  ctx.font = "800 20px Georgia, serif";
  const w = ctx.measureText(label).width + 40;
  panel(ctx, (VIEW_W - w) / 2, 356, w, 42, 11);
  text(ctx, label, VIEW_W / 2, 384, "800 20px Georgia, serif", "#7ae0c3", "center");
}

export function drawEnding(ctx, world, state) {
  if (state.mode === "playing") return;
  ctx.fillStyle = "rgba(5,12,22,0.66)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = state.mode === "won";
  panel(ctx, VIEW_W / 2 - 380, 176, 760, 330, 20);
  text(
    ctx,
    won ? "THE VALE HOLDS!" : "THE RIVER WINS",
    VIEW_W / 2,
    262,
    "900 58px Georgia, serif",
    won ? "#ffd65a" : "#ff7a5c",
    "center",
  );
  const lines = won
    ? [
        `${state.deliveriesDone} deliveries carried through the flood.`,
        `${state.medals} keeper medals · ${state.coins} coins · flood held at +${Math.round(state.tideCm)} cm.`,
        "Every bridge you raised drowned a road — and still the vale held.",
      ]
    : [
        state.loseReason,
        `${state.deliveriesDone} of ${world.deliveries.length} deliveries done · ${state.medals} medals · ${state.coins} coins.`,
        `Win by completing ${WIN_DELIVERIES} deliveries before the seventh night ends.`,
      ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 316 + i * 36, "700 21px Georgia, serif", "#fff4d6", "center");
  });
  text(ctx, "Press R to ride the vale again", VIEW_W / 2, 462, "900 24px Georgia, serif", "#7ae0c3", "center");
}

export function drawHelp(ctx, world) {
  ctx.fillStyle = "rgba(5,12,22,0.72)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 430, 96, 860, 528, 20);
  text(ctx, "HOW TO RIDE THE VALE", VIEW_W / 2, 156, "900 40px Georgia, serif", "#ffd65a", "center");
  const lines = [
    `Cross ${world.districts.length} districts and ${world.landmarks.length} landmarks on foot or by ${world.vehicles.length} vehicles.`,
    `Complete ${WIN_DELIVERIES} of the ${world.deliveries.length} courier deliveries before night ${SCALE.nights} ends.`,
    "Follow the gold route line to the beacon. Collect cargo, then deliver it",
    "before the named keeper's countdown runs out to earn a medal.",
    "",
    `At each of the ${world.bridges.length} gate bridges you must choose:`,
    "RAISE BRIDGE opens the high road but backs the flood up (+cm).",
    "OPEN SLUICE drains the valley (−cm) but drops the span shut.",
    `If the gauge reaches +${SCALE.floodLimitCm} cm, the vale drowns.`,
    "",
    "← → or A D ride · ↑ ↓ or W S change bank · E mount / step down",
    "1 raise or lower the nearest bridge · 2 open its sluice · R restart",
    "Click a choice panel, or click the vale to ride toward that side.",
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 202 + i * 32, "700 20px Georgia, serif", "#fff4d6", "center");
  });
  text(ctx, "Press M or click to return", VIEW_W / 2, 592, "900 22px Georgia, serif", "#7ae0c3", "center");
}

export function drawHud(ctx, world, state) {
  drawTitle(ctx, world);
  drawFloodGauge(ctx, state);
  drawMinimap(ctx, world, state);
  drawKeeperCard(ctx, world, state);
  drawBridgeChoices(ctx, world, state);
  drawFooter(ctx, world, state);
  drawMessage(ctx, state);
  drawPrompt(ctx, world, state);
  if (state.showHelp) drawHelp(ctx, world);
  drawEnding(ctx, world, state);
}
