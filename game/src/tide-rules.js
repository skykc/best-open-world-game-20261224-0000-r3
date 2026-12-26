// Tide rules: the flood is the clock, bridges are the lever, and every
// lever pull drowns a road somewhere else. Pure state transitions live
// here so the renderer only ever draws what the rules decided.

import { SCALE, WORLD_WIDTH } from "./world-data.js";

export const WIN_DELIVERIES = 20;
export const NIGHT_SECONDS = 150;

export function newGame(world) {
  return {
    mode: "playing", // playing | won | lost
    loseReason: "",
    timeSec: 0,
    night: 1,
    nightClock: 0,
    tideCm: 240,
    tideRateCmPerSec: 1.1,
    player: {
      x: world.landmarks[0].x,
      lane: 1,
      lanePos: 0.55, // -1 north bank .. 1 south bank, smooth
      facing: 1,
      speedNow: 0,
      bob: 0,
    },
    vehicleId: null,
    carrying: null, // delivery id in the satchel
    activeDeliveryId: 0,
    keeperDeadline: world.keepers[0].patienceSec,
    deliveriesDone: 0,
    medals: 0,
    lives: 3,
    coins: 0,
    message: "Carry the cargo. Mind the water.",
    messageUntil: 6,
    lastChoice: null, // {kind, bridgeId, deltaCm, at}
    choiceFlashUntil: 0,
    discovered: new Set([0]),
    splash: 0,
  };
}

export function currentDistrict(world, x) {
  let best = world.districts[0];
  for (const d of world.districts) {
    if (Math.abs(d.x - x) < Math.abs(best.x - x)) best = d;
  }
  return best;
}

export function activeDelivery(world, state) {
  return world.deliveries[state.activeDeliveryId] || null;
}

export function deliveryTarget(world, state) {
  const job = activeDelivery(world, state);
  if (!job) return null;
  const landmarkId = state.carrying === job.id ? job.toId : job.fromId;
  return world.landmarks[landmarkId];
}

export function nearestBridge(world, x, within = 190) {
  let best = null;
  for (const bridge of world.bridges) {
    const dist = Math.abs(bridge.x - x);
    if (dist < within && (!best || dist < best.dist)) best = { bridge, dist };
  }
  return best ? best.bridge : null;
}

export function nearestVehicle(world, state, within = 120) {
  if (state.vehicleId !== null) return null;
  let best = null;
  for (const vehicle of world.vehicles) {
    const dist = Math.abs(vehicle.x - state.player.x);
    if (dist < within && (!best || dist < best.dist)) best = { vehicle, dist };
  }
  return best ? best.vehicle : null;
}

// The two numeric choices at a bridge. Raising the span opens the high
// road but backs the river up (+cm everywhere). Opening the sluice drains
// the valley (-cm) but the span drops and the crossing closes for a while.
export function bridgeChoices(bridge) {
  return [
    {
      key: "1",
      kind: "raise",
      label: bridge.raised ? "LOWER BRIDGE" : "RAISE BRIDGE",
      deltaCm: bridge.raised ? -bridge.raiseCm : bridge.raiseCm,
      effect: bridge.raised
        ? "high road closes, water eases"
        : "high road opens, low road drowns",
    },
    {
      key: "2",
      kind: "sluice",
      label: "OPEN SLUICE",
      deltaCm: -bridge.sluiceCm,
      effect: "valley drains, span drops shut",
    },
  ];
}

export function applyBridgeChoice(world, state, bridge, kind) {
  const choice = bridgeChoices(bridge).find((c) => c.kind === kind);
  if (!choice) return null;
  if (kind === "raise") {
    bridge.raised = !bridge.raised;
  } else {
    bridge.raised = false;
    bridge.sluiceOpenUntil = state.timeSec + 25;
  }
  const before = state.tideCm;
  state.tideCm = clamp(state.tideCm + choice.deltaCm, 40, SCALE.floodLimitCm + 200);
  const applied = Math.round(state.tideCm - before);
  state.lastChoice = { kind, bridgeId: bridge.id, deltaCm: applied, at: state.timeSec };
  state.choiceFlashUntil = state.timeSec + 2.4;
  state.splash = 1;
  state.message =
    kind === "raise" && bridge.raised
      ? `${bridge.name} rises. The low road goes under.`
      : kind === "sluice"
        ? `${bridge.name} sluice roars open. The valley breathes out.`
        : `${bridge.name} settles back into the mist.`;
  state.messageUntil = state.timeSec + 4;
  return { ...choice, deltaCm: applied };
}

// Can the player be at this x right now? A drowned low road blocks feet
// and road vehicles; boats and anything airborne laugh at the flood.
export function passableAt(world, state, x) {
  const district = currentDistrict(world, x);
  const vehicle =
    state.vehicleId === null ? null : world.vehicles[state.vehicleId];
  const proof = vehicle ? vehicle.floodProofCm : 300;
  const depth = state.tideCm - district.terraceCm;
  if (depth <= proof - 300 + 300 && state.tideCm <= proof) return { ok: true, depth };
  const bridge = nearestBridge(world, x, 150);
  if (bridge && bridge.raised) return { ok: true, depth, viaBridge: bridge };
  return { ok: state.tideCm <= proof, depth };
}

function nextJob(world, state) {
  const open = world.deliveries.filter((d) => !d.done);
  if (!open.length) return null;
  // Prefer the job whose pickup is nearest, so routes stay readable.
  open.sort(
    (a, b) =>
      Math.abs(world.landmarks[a.fromId].x - state.player.x) -
      Math.abs(world.landmarks[b.fromId].x - state.player.x),
  );
  return open[0];
}

export function interact(world, state) {
  const vehicle = nearestVehicle(world, state);
  if (state.vehicleId !== null) {
    const current = world.vehicles[state.vehicleId];
    current.x = state.player.x;
    state.vehicleId = null;
    state.message = `You step down from the ${current.name}.`;
    state.messageUntil = state.timeSec + 3;
    return "dismount";
  }
  if (vehicle) {
    state.vehicleId = vehicle.id;
    state.message = `${vehicle.name}: ${vehicle.blurb}.`;
    state.messageUntil = state.timeSec + 3.5;
    return "mount";
  }
  return null;
}

function checkDelivery(world, state) {
  const job = activeDelivery(world, state);
  if (!job || job.done) return;
  const target = deliveryTarget(world, state);
  if (Math.abs(target.x - state.player.x) > 70) return;
  if (state.carrying !== job.id) {
    state.carrying = job.id;
    const keeper = world.keepers[job.keeperId];
    state.keeperDeadline = state.timeSec + keeper.patienceSec;
    state.message = `${keeper.name} the ${keeper.role} hands you ${job.cargo}.`;
    state.messageUntil = state.timeSec + 4;
    return;
  }
  job.done = true;
  state.carrying = null;
  state.deliveriesDone += 1;
  const inTime = state.timeSec <= state.keeperDeadline;
  const pay = job.reward + (inTime ? 25 : 0);
  state.coins += pay;
  if (inTime) state.medals += 1;
  state.message = inTime
    ? `Delivered ${job.cargo} in time. +${pay} coins, keeper medal earned.`
    : `Delivered ${job.cargo}, late. +${pay} coins.`;
  state.messageUntil = state.timeSec + 4.5;
  if (state.deliveriesDone >= WIN_DELIVERIES) {
    state.mode = "won";
    return;
  }
  const next = nextJob(world, state);
  if (next) {
    state.activeDeliveryId = next.id;
    const keeper = world.keepers[next.keeperId];
    state.keeperDeadline = state.timeSec + keeper.patienceSec + 45;
  }
}

export function stepGame(world, state, input, dt) {
  if (state.mode !== "playing") return;
  state.timeSec += dt;
  state.nightClock += dt;
  if (state.nightClock >= NIGHT_SECONDS) {
    state.nightClock = 0;
    state.night += 1;
    state.tideRateCmPerSec += 0.55;
    state.message =
      state.night <= SCALE.nights
        ? `Night ${state.night} of ${SCALE.nights}. The river climbs faster.`
        : "The seventh night ends.";
    state.messageUntil = state.timeSec + 5;
    if (state.night > SCALE.nights) {
      if (state.deliveriesDone >= WIN_DELIVERIES) state.mode = "won";
      else {
        state.mode = "lost";
        state.loseReason = `Seven nights passed with ${state.deliveriesDone} of ${WIN_DELIVERIES} deliveries done.`;
      }
      return;
    }
  }

  // The river never waits: it climbs, faster each night, and every raised
  // bridge backs it up a little more.
  const raisedCount = world.bridges.filter((b) => b.raised).length;
  state.tideCm += (state.tideRateCmPerSec + raisedCount * 0.22) * dt;
  if (state.tideCm >= SCALE.floodLimitCm) {
    state.mode = "lost";
    state.loseReason = `The flood gauge hit +${SCALE.floodLimitCm} cm and the vale went under.`;
    return;
  }

  const vehicle =
    state.vehicleId === null ? null : world.vehicles[state.vehicleId];
  const baseSpeed = vehicle ? 240 * vehicle.speed : 205;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const laneDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  state.player.lanePos = clamp(state.player.lanePos + laneDir * dt * 1.7, -1, 1);
  state.player.lane = state.player.lanePos < 0 ? -1 : 1;

  const gate = passableAt(world, state, state.player.x + dir * 60);
  const speed = gate.ok ? baseSpeed : baseSpeed * 0.22;
  if (!gate.ok && dir !== 0) {
    state.splash = Math.min(1, state.splash + dt * 2);
    if (state.timeSec > state.messageUntil) {
      state.message = "Drowned road. Raise a bridge, open a sluice, or find a boat.";
      state.messageUntil = state.timeSec + 2.5;
    }
  }
  state.player.x = clamp(state.player.x + dir * speed * dt, 90, WORLD_WIDTH - 90);
  state.player.speedNow = dir * speed;
  if (dir !== 0) state.player.facing = dir;
  state.player.bob += Math.abs(dir) * dt * (vehicle ? 6 : 11);
  if (vehicle) vehicle.x = state.player.x;

  const district = currentDistrict(world, state.player.x);
  if (!state.discovered.has(district.id)) {
    state.discovered.add(district.id);
    state.coins += 15;
    state.message = `Discovered ${district.name}, home of ${district.trade}. +15 coins.`;
    state.messageUntil = state.timeSec + 4;
  }

  // Standing in deep water on foot costs a life, with a grace shove uphill.
  const proof = vehicle ? vehicle.floodProofCm : 300;
  if (state.tideCm > proof + 260 && !gate.viaBridge) {
    state.lives -= 1;
    state.splash = 1;
    if (state.lives <= 0) {
      state.mode = "lost";
      state.loseReason = "The current took the last of your strength.";
      return;
    }
    state.tideCm = Math.max(80, state.tideCm - 180);
    state.message = `Swept off your feet. ${state.lives} ${state.lives === 1 ? "life" : "lives"} left.`;
    state.messageUntil = state.timeSec + 4;
  }

  state.splash = Math.max(0, state.splash - dt * 0.8);
  checkDelivery(world, state);
}

export function keeperCountdown(world, state) {
  const job = activeDelivery(world, state);
  if (!job) return null;
  const keeper = world.keepers[job.keeperId];
  return {
    keeper,
    secondsLeft: Math.max(0, Math.ceil(state.keeperDeadline - state.timeSec)),
  };
}

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}
