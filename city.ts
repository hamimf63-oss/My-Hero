export const PITCH = 70;
export const ROAD = 18;
export const G0 = -4;
export const G1 = 3;
export const R0 = -4;
export const R1 = 4;

export type Building = {
  id: number;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
};

export type Road = {
  axis: "x" | "z";
  fixed: number;
  min: number;
  max: number;
};

export const BUILDINGS: Building[] = [];
export const LAMPS: { x: number; z: number }[] = [];
export const ROADS: Road[] = [];

export const WORLD_MIN = R0 * PITCH - 30;
export const WORLD_MAX = R1 * PITCH + 30;

export const CRATER = {
  x: -1 * PITCH + PITCH / 2,
  z: 2 * PITCH + PITCH / 2,
};
export const SPAWN = { x: 0, z: 3 * PITCH, yaw: 0 };
export const PLAZA = {
  x: 2 * PITCH + PITCH / 2,
  z: -2 * PITCH + PITCH / 2,
};

function hash(a: number, b: number) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

for (let ix = G0; ix <= G1; ix++) {
  for (let iz = G0; iz <= G1; iz++) {
    if (ix === 2 && iz === -2) continue;
    if (ix === -1 && iz === 2) continue;
    const x0 = ix * PITCH + ROAD / 2;
    const x1 = (ix + 1) * PITCH - ROAD / 2;
    const z0 = iz * PITCH + ROAD / 2;
    const z1 = (iz + 1) * PITCH - ROAD / 2;
    const spanX = x1 - x0;
    const spanZ = z1 - z0;
    const hsh = hash(ix + 8, iz + 5);
    const inset = 0.16 + (hsh % 0.08);
    const w = spanX * (1 - inset);
    const d = spanZ * (1 - inset * 0.9);
    const x = (x0 + x1) / 2 + (hash(ix, iz + 2) - 0.5) * 4;
    const z = (z0 + z1) / 2 + (hash(iz, ix + 4) - 0.5) * 4;
    let height = 8 + Math.floor(hash(ix + 3, iz + 9) * 8) * 4.5;
    if (ix === 3 && iz === -2) height = 68;
    else if (hash(ix + 1, iz + 11) > 0.82) height += 16;
    BUILDINGS.push({
      id: BUILDINGS.length,
      x,
      z,
      w,
      d,
      h: height,
    });
  }
}

for (let i = R0; i <= R1; i++) {
  const fixed = i * PITCH;
  ROADS.push({ axis: "x", fixed, min: WORLD_MIN + 8, max: WORLD_MAX - 8 });
  ROADS.push({ axis: "z", fixed, min: WORLD_MIN + 8, max: WORLD_MAX - 8 });
  for (let j = R0; j <= R1; j++) {
    LAMPS.push({ x: i * PITCH, z: j * PITCH });
  }
}

export function cellCenter(ix: number, iz: number) {
  return { x: ix * PITCH + PITCH / 2, z: iz * PITCH + PITCH / 2 };
}

export function groundHeight(x: number, z: number) {
  let h = 0;
  for (const b of BUILDINGS) {
    if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2) {
      if (b.h > h) h = b.h;
    }
  }
  return h;
}

export function resolveXZ(x: number, z: number, y: number, radius: number) {
  let ox = x;
  let oz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of BUILDINGS) {
      if (y > b.h - 0.35) continue;
      const minX = b.x - b.w / 2 - radius;
      const maxX = b.x + b.w / 2 + radius;
      const minZ = b.z - b.d / 2 - radius;
      const maxZ = b.z + b.d / 2 + radius;
      if (ox < minX || ox > maxX || oz < minZ || oz > maxZ) continue;
      const dl = ox - minX;
      const dr = maxX - ox;
      const dt = oz - minZ;
      const db = maxZ - oz;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) ox = minX;
      else if (m === dr) ox = maxX;
      else if (m === dt) oz = minZ;
      else oz = maxZ;
    }
  }
  if (ox < WORLD_MIN) ox = WORLD_MIN;
  if (ox > WORLD_MAX) ox = WORLD_MAX;
  if (oz < WORLD_MIN) oz = WORLD_MIN;
  if (oz > WORLD_MAX) oz = WORLD_MAX;
  return { x: ox, z: oz };
}
