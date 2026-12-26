// Main loop for TIDEBRIDGE VALE. Wires the world data, tide rules,
// valley renderer, HUD and controls together, and provides the four
// screenshot presets (?shot=1..4) that show the flood escalating across
// dawn, midday, dusk and a storm night in four different vehicles.

import { buildWorld, verifyScale, TITLE } from "./world-data.js";
import {
  NIGHT_SECONDS,
  applyBridgeChoice,
  interact,
  nearestBridge,
  newGame,
  stepGame,
} from "./tide-rules.js";
import { drawValley, VIEW_H, VIEW_W } from "./valley-renderer.js";
import { drawHud } from "./hud-map.js";
import { ValeAudio, createInput } from "./controls-audio.js";

const canvas = document.getElementById("vale");
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext("2d");
document.title = TITLE;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || 20261224;
let world = buildWorld(seed);
let state = newGame(world);
state.skyPhase = 0.12;
state.showHelp = false;
const audio = new ValeAudio();
let lastMode = state.mode;
let lastDeliveries = 0;

function restart() {
  world = buildWorld(seed);
  state = newGame(world);
  state.skyPhase = 0.12;
  state.showHelp = false;
  lastMode = state.mode;
  lastDeliveries = 0;
  expose();
}

function handleAction(action) {
  if (action === "help") {
    state.showHelp = !state.showHelp;
    return;
  }
  if (action === "click") {
    if (state.showHelp) state.showHelp = false;
    audio.ensure();
    return;
  }
  if (action === "restart") {
    restart();
    return;
  }
  if (state.mode !== "playing" || state.showHelp) return;
  audio.ensure();
  if (action === "interact") {
    const result = interact(world, state);
    if (result) audio.mount();
  } else if (action === "raise" || action === "sluice") {
    const bridge = nearestBridge(world, state.player.x, 260);
    if (!bridge) {
      state.message = "Ride closer to a gate bridge to pull its levers.";
      state.messageUntil = state.timeSec + 2.5;
      return;
    }
    const applied = applyBridgeChoice(world, state, bridge, action);
    if (applied) {
      if (action === "raise") audio.raiseBridge();
      else audio.sluice();
    }
  }
}

const input = createInput(canvas, handleAction);

// Screenshot presets: four angles on the same escalating flood. Each one
// is a real game state (vehicle mounted, cargo aboard, keeper waiting,
// a bridge decision on screen), never a painted backdrop.
function applyShotPreset(n) {
  const presets = {
    1: { phase: 0.07, tide: 240, night: 1, done: 7, medals: 4, coins: 612, vehicle: 1, bridge: 0, wait: 42, lane: 0.02 },
    2: { phase: 0.36, tide: 460, night: 3, done: 13, medals: 8, coins: 1180, vehicle: 3, bridge: 3, wait: 35, lane: 0.1 },
    3: { phase: 0.7, tide: 680, night: 5, done: 17, medals: 11, coins: 1644, vehicle: 4, bridge: 5, wait: 24, lane: 0.22 },
    4: { phase: 0.97, tide: 860, night: 7, done: 19, medals: 14, coins: 2017, vehicle: 6, bridge: 7, wait: 9, lane: 0.25 },
  };
  const p = presets[n];
  if (!p) return;
  const bridge = world.bridges[p.bridge];
  bridge.raised = false;
  if (n === 3) bridge.sluiceOpenUntil = 9999;
  state.player.x = bridge.x + 70;
  state.player.lanePos = p.lane;
  state.player.facing = 1;
  state.player.speedNow = 180;
  state.vehicleId = p.vehicle;
  world.vehicles[p.vehicle].x = state.player.x;
  state.tideCm = p.tide;
  state.night = p.night;
  state.nightClock = p.phase * NIGHT_SECONDS;
  state.skyPhase = p.phase;
  state.fixedSky = true;
  state.deliveriesDone = p.done;
  state.medals = p.medals;
  state.coins = p.coins;
  state.lives = n === 4 ? 2 : 3;
  state.timeSec = 400 + n * 137;
  // Mark earlier jobs done and pick a live job whose beacon lies ahead.
  world.deliveries.forEach((d, i) => {
    d.done = i < p.done;
  });
  const ahead = world.deliveries
    .filter((d) => !d.done && world.landmarks[d.toId].x > state.player.x + 260)
    .sort((a, b) => world.landmarks[a.toId].x - world.landmarks[b.toId].x)[0];
  const job = ahead || world.deliveries[p.done];
  job.done = false;
  state.activeDeliveryId = job.id;
  state.carrying = job.id;
  state.keeperDeadline = state.timeSec + p.wait;
  for (let i = 0; i <= bridge.toDistrict; i++) state.discovered.add(i);
  state.lastChoice =
    n === 3
      ? { kind: "sluice", bridgeId: bridge.id, deltaCm: -bridge.sluiceCm, at: state.timeSec }
      : null;
  state.choiceFlashUntil = n === 3 ? state.timeSec + 999 : 0;
  state.message =
    n === 1
      ? "Dawn at the First Lantern Span — raise it, or drain the vale?"
      : n === 2
        ? "Moth Glider over the Orchid Terraces. Flood still climbing."
        : n === 3
          ? "Sluice open at dusk — draining the vale, span dropped."
          : "Storm night. One delivery from holding the vale.";
  state.messageUntil = state.timeSec + 999;
}

const shot = Number(params.get("shot"));
if (shot >= 1 && shot <= 4) applyShotPreset(shot);
if (params.get("help") === "1") state.showHelp = true;

function expose() {
  window.__tidebridge = { world, state, scale: verifyScale(world), title: TITLE };
}
expose();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.showHelp) stepGame(world, state, input, dt);
  if (!state.fixedSky) {
    state.skyPhase = 0.05 + (state.nightClock / NIGHT_SECONDS) * 0.9;
  }
  if (state.deliveriesDone > lastDeliveries) {
    lastDeliveries = state.deliveriesDone;
    audio.deliver();
  }
  if (state.mode !== lastMode) {
    lastMode = state.mode;
    audio.ending(state.mode === "won");
  }
  drawValley(ctx, world, state);
  drawHud(ctx, world, state);
  expose();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
