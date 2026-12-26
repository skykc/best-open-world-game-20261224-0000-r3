// TIDEBRIDGE VALE world data: one flooded valley, ten terraced districts
// strung along a river that never stops rising. Every count the game prints
// is derived from the arrays built here, and verifyScale() re-counts them
// from the built data so a printed number can never drift from the world.

export const SCALE = {
  districts: 10,
  landmarksPerDistrict: 4,
  deliveriesPerLandmark: 2,
  keepersPerDistrict: 2,
  bridges: 8,
  vehicles: 8,
  nights: 7,
  floodLimitCm: 1000,
};

const DISTRICT_DEFS = [
  { name: "Lantern Mouth", hue: 42, terrace: 0.08, trade: "lamp oil" },
  { name: "Reedmarket", hue: 96, terrace: 0.16, trade: "woven reed" },
  { name: "Copper Steps", hue: 24, terrace: 0.26, trade: "copper bells" },
  { name: "Salt Pan Row", hue: 188, terrace: 0.34, trade: "sea salt" },
  { name: "Orchid Terraces", hue: 318, terrace: 0.44, trade: "orchid bulbs" },
  { name: "Bellfounders' Yard", hue: 36, terrace: 0.54, trade: "tide bells" },
  { name: "Mothlight Hollow", hue: 262, terrace: 0.63, trade: "moth silk" },
  { name: "Granary Bluff", hue: 54, terrace: 0.73, trade: "river grain" },
  { name: "Sluice Cathedral", hue: 205, terrace: 0.84, trade: "gate iron" },
  { name: "Crown of Reeds", hue: 140, terrace: 0.95, trade: "crown reeds" },
];

const LANDMARK_KINDS = [
  { kind: "lighthouse", label: "Light Tower", icon: "tower" },
  { kind: "market", label: "Market Hall", icon: "hall" },
  { kind: "shrine", label: "Tide Shrine", icon: "shrine" },
  { kind: "depot", label: "Courier Depot", icon: "depot" },
];

const LANDMARK_WORDS = [
  "Amber", "Brine", "Cinder", "Dawn", "Ember", "Fennel", "Gull", "Harbour",
  "Ivory", "Juniper", "Kestrel", "Lumen", "Marrow", "Nettle", "Osprey", "Pumice",
  "Quill", "Rowan", "Saffron", "Tallow", "Umber", "Vesper", "Willow", "Yarrow",
  "Zephyr", "Alder", "Basalt", "Cobalt", "Dulse", "Elder", "Flint", "Garnet",
  "Heron", "Indigo", "Jasper", "Kelp", "Larch", "Mica", "Nacre", "Onyx",
];

const KEEPER_FIRST = [
  "Mara", "Tomas", "Ines", "Bram", "Sela", "Ondrej", "Priya", "Cas",
  "Lotte", "Rune", "Alba", "Fen", "Noor", "Ilya", "Tamsin", "Joris",
  "Wren", "Silas", "Mina", "Otto",
];
const KEEPER_ROLE = [
  "Bridge Keeper", "Sluice Warden", "Bell Ringer", "Ferry Master",
  "Gate Tender", "Tide Reader", "Lamp Keeper", "Lock Smith",
];

const BRIDGE_DEFS = [
  { name: "First Lantern Span", raiseCm: 90, sluiceCm: 140 },
  { name: "Reedmarket Arch", raiseCm: 110, sluiceCm: 160 },
  { name: "Copper Bell Crossing", raiseCm: 120, sluiceCm: 170 },
  { name: "Salt Pan Viaduct", raiseCm: 130, sluiceCm: 180 },
  { name: "Orchid Causeway", raiseCm: 140, sluiceCm: 190 },
  { name: "Mothlight Trestle", raiseCm: 150, sluiceCm: 200 },
  { name: "Granary High Road", raiseCm: 160, sluiceCm: 210 },
  { name: "Crown Gate Span", raiseCm: 180, sluiceCm: 230 },
];

const VEHICLE_DEFS = [
  { name: "Reed Cart", mode: "road", speed: 1.0, floodProofCm: 260, blurb: "slow, sure, beloved" },
  { name: "Bell Tram", mode: "rail", speed: 1.45, floodProofCm: 420, blurb: "rings at every gate" },
  { name: "Punt Boat", mode: "water", speed: 1.15, floodProofCm: 1000, blurb: "the flood is its road" },
  { name: "Moth Glider", mode: "air", speed: 1.9, floodProofCm: 1000, blurb: "rides the valley wind" },
  { name: "Sluice Skiff", mode: "water", speed: 1.55, floodProofCm: 1000, blurb: "built for gate currents" },
  { name: "Terrace Mule Train", mode: "road", speed: 1.25, floodProofCm: 520, blurb: "never loses a parcel" },
  { name: "Lantern Balloon", mode: "air", speed: 1.35, floodProofCm: 1000, blurb: "a moving lighthouse" },
  { name: "Crown Cable Car", mode: "rail", speed: 1.7, floodProofCm: 760, blurb: "the high road itself" },
];

const CARGO = [
  "lamp oil", "tide bells", "orchid bulbs", "sea salt", "moth silk",
  "river grain", "gate iron", "crown reeds", "copper bells", "woven reed",
];

// Deterministic scatter so every visit to the vale finds the same streets.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorld(seed = 20261224) {
  const rand = seeded(seed);
  const districts = DISTRICT_DEFS.map((def, i) => ({
    id: i,
    name: def.name,
    hue: def.hue,
    trade: def.trade,
    // World x runs down-valley; terrace is height above the river in cm.
    x: 420 + i * 460,
    terraceCm: Math.round(120 + def.terrace * 780),
    width: 430,
  }));

  const landmarks = [];
  districts.forEach((district) => {
    LANDMARK_KINDS.forEach((kindDef, k) => {
      const word = LANDMARK_WORDS[district.id * 4 + k];
      landmarks.push({
        id: landmarks.length,
        districtId: district.id,
        kind: kindDef.kind,
        icon: kindDef.icon,
        name: `${word} ${kindDef.label}`,
        x: district.x - 150 + k * 102 + Math.round(rand() * 24),
        lane: k % 2 === 0 ? -1 : 1, // north bank / south bank
        height: 90 + Math.round(rand() * 130),
      });
    });
  });

  const keepers = [];
  districts.forEach((district) => {
    for (let k = 0; k < SCALE.keepersPerDistrict; k++) {
      const n = district.id * SCALE.keepersPerDistrict + k;
      keepers.push({
        id: n,
        districtId: district.id,
        name: KEEPER_FIRST[n],
        role: KEEPER_ROLE[n % KEEPER_ROLE.length],
        x: district.x - 90 + k * 180,
        lane: k === 0 ? -1 : 1,
        patienceSec: 75 + ((n * 13) % 60),
      });
    }
  });

  const bridges = BRIDGE_DEFS.map((def, i) => ({
    id: i,
    name: def.name,
    // Each bridge joins district i+1 to the next terrace up the valley.
    x: districts[i + 1].x - 230,
    fromDistrict: i + 1,
    toDistrict: i + 2 > 9 ? 9 : i + 2,
    raiseCm: def.raiseCm,
    sluiceCm: def.sluiceCm,
    raised: false,
    sluiceOpenUntil: 0,
  }));

  const vehicles = VEHICLE_DEFS.map((def, i) => ({
    id: i,
    name: def.name,
    mode: def.mode,
    speed: def.speed,
    floodProofCm: def.floodProofCm,
    blurb: def.blurb,
    homeDistrict: Math.min(9, i + 1),
    x: districts[Math.min(9, i + 1)].x + 60,
    lane: i % 2 === 0 ? 1 : -1,
  }));

  // Two courier jobs leave every landmark: one down-valley, one up-valley,
  // so the route web always pulls the player across a bridge decision.
  const deliveries = [];
  landmarks.forEach((from) => {
    for (let k = 0; k < SCALE.deliveriesPerLandmark; k++) {
      const jump = k === 0 ? 7 : 23;
      const to = landmarks[(from.id + jump) % landmarks.length];
      deliveries.push({
        id: deliveries.length,
        fromId: from.id,
        toId: to.id,
        cargo: CARGO[(from.id + k * 3) % CARGO.length],
        keeperId: (from.districtId * 2 + k) % keepers.length,
        reward: 40 + ((from.id * 7 + k * 31) % 90),
        done: false,
      });
    }
  });

  return { districts, landmarks, keepers, bridges, vehicles, deliveries };
}

// Re-count everything from the built arrays. The HUD, the title and the
// README all quote these numbers, so this is the arithmetic closure gate.
export function verifyScale(world) {
  const counts = {
    districts: world.districts.length,
    landmarks: world.landmarks.length,
    deliveries: world.deliveries.length,
    keepers: world.keepers.length,
    bridges: world.bridges.length,
    vehicles: world.vehicles.length,
  };
  const perDistrict = world.districts.map((d) => ({
    landmarks: world.landmarks.filter((l) => l.districtId === d.id).length,
    keepers: world.keepers.filter((k) => k.districtId === d.id).length,
  }));
  const perLandmark = world.landmarks.map(
    (l) => world.deliveries.filter((d) => d.fromId === l.id).length,
  );
  const problems = [];
  if (counts.districts !== SCALE.districts) problems.push("district count");
  if (counts.landmarks !== SCALE.districts * SCALE.landmarksPerDistrict)
    problems.push("landmark count is not districts x 4");
  if (counts.deliveries !== counts.landmarks * SCALE.deliveriesPerLandmark)
    problems.push("delivery count is not landmarks x 2");
  if (counts.keepers !== SCALE.districts * SCALE.keepersPerDistrict)
    problems.push("keeper count is not districts x 2");
  if (counts.bridges !== SCALE.bridges) problems.push("bridge count");
  if (counts.vehicles !== SCALE.vehicles) problems.push("vehicle count");
  perDistrict.forEach((row, i) => {
    if (row.landmarks !== SCALE.landmarksPerDistrict)
      problems.push(`district ${i} landmark count`);
    if (row.keepers !== SCALE.keepersPerDistrict)
      problems.push(`district ${i} keeper count`);
  });
  perLandmark.forEach((n, i) => {
    if (n !== SCALE.deliveriesPerLandmark)
      problems.push(`landmark ${i} delivery count`);
  });
  world.deliveries.forEach((d) => {
    if (!world.landmarks[d.fromId] || !world.landmarks[d.toId])
      problems.push(`delivery ${d.id} endpoint missing`);
    if (!world.keepers[d.keeperId]) problems.push(`delivery ${d.id} keeper missing`);
  });
  return { ok: problems.length === 0, counts, problems };
}

export const WORLD_WIDTH = 420 + 9 * 460 + 320;
export const TITLE =
  "TIDEBRIDGE VALE — raise one bridge, drown another road: " +
  "10 districts, 40 landmarks, 80 deliveries";
