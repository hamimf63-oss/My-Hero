import {
  BUILDINGS,
  CRATER,
  LAMPS,
  PLAZA,
  ROADS,
  SPAWN,
  WORLD_MAX,
  WORLD_MIN,
  groundHeight,
  resolveXZ,
} from "./city";

export const LUMEN_MAX = 100;

export type Kind =
  | "thug"
  | "sniper"
  | "van"
  | "car"
  | "drone"
  | "rubble"
  | "fire"
  | "shard"
  | "boss"
  | "bolt"
  | "missile"
  | "ped";

export type Ent = {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  r: number;
  h: number;
  alive: boolean;
  tag: string;
  timer: number;
  extra: number;
  extra2: number;
};

export type Fx = { kind: "boom" | "spark" | "ring"; x: number; y: number; z: number; mag: number };

export type Card = {
  kind: "complete" | "down" | "ending";
  title: string;
  body: string;
};

export type Input = {
  throttle: number;
  steer: number;
  up: boolean;
  down: boolean;
  beam: boolean;
  punch: boolean;
  dash: boolean;
  interact: boolean;
};

export type Player = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  hp: number;
  lumen: number;
  flying: boolean;
  invuln: number;
  dashCd: number;
  punchCd: number;
  hurt: number;
  healCd: number;
};

export type World = {
  player: Player;
  ents: Ent[];
  nextId: number;
  mission: number;
  progress: number;
  score: number;
  clock: number;
  hold: null | "down" | "complete" | "ending";
  card: Card | null;
  cleared: boolean;
  fx: Fx[];
  shake: number;
  nearLamp: boolean;
  objective: { x: number; z: number; label: string } | null;
  crime: { x: number; z: number; left: number } | null;
  crimeTimer: number;
  heat: number;
  radio: string;
  shardsGot: number[];
  getawayT: number;
  beamLen: number;
  beaming: boolean;
  said: number;
  slam: number;
  lampsDrunk: number[];
};

export type Save = {
  mission: number;
  score: number;
  shardsGot: number[];
  cleared: boolean;
};

const SAVE_KEY = "halden-gold-hour-v1";

export const MISSIONS: { title: string; lead: string; done: string }[] = [
  {
    title: "The Walk Home",
    lead: "Reach the crater on Halden. That is where 2:07 happened.",
    done: "The foil blanket is a cape now. The dress shirt never burned. You are still late for nothing.",
  },
  {
    title: "Borrowed Light",
    lead: "Stand in three streetlamps and press E. Your ribs are a battery.",
    done: "Flight, the beam, skin that turns slugs into bruises — all of it is rented from the lamps. Go dark and you are just Kane from the night shift.",
  },
  {
    title: "Glass and Smoke",
    lead: "Fires on the next block. Beam them out. Punch the rubble off people.",
    done: "Nobody asked if you were from the sky. They asked if you were hurt. Not while the lamps hold.",
  },
  {
    title: "Night Shift",
    lead: "Four Umbra vans are running a shard fragment across the ward. Stop them.",
    done: "Your old floor signed the manifest. Director Marrow still thinks you clocked out.",
  },
  {
    title: "High Windows",
    lead: "Three nests on the roofs. You will have to leave the street.",
    done: "From up here the ward is warm windows and bad decisions. Both of them are yours now.",
  },
  {
    title: "Redline",
    lead: "A getaway is hauling the last sliver. Ground it before the loop ends.",
    done: "Same gold as the crater. They have been feeding it to something in the spire.",
  },
  {
    title: "Static Weather",
    lead: "Umbra drones killed the dock lights. Burn the net.",
    done: "The dock lamps stutter back on. Your ribs answer them.",
  },
  {
    title: "The Null Spire",
    lead: "Director Marrow is walking the plaza in the engine he built from your meteor. End it. When the plaza flashes, get off the ground.",
    done: "",
  },
];

function hypot(x: number, z: number) {
  return Math.hypot(x, z);
}

function moveToward(v: number, target: number, max: number) {
  const d = target - v;
  if (Math.abs(d) <= max) return target;
  return v + Math.sign(d) * max;
}

function faceYaw(dx: number, dz: number) {
  return Math.atan2(-dx, -dz);
}

export function createWorld(): World {
  const w: World = {
    player: {
      x: SPAWN.x,
      y: 0,
      z: SPAWN.z,
      yaw: SPAWN.yaw,
      speed: 0,
      vy: 0,
      hp: 100,
      lumen: 70,
      flying: false,
      invuln: 1.2,
      dashCd: 0,
      punchCd: 0,
      hurt: 0,
      healCd: 0,
    },
    ents: [],
    nextId: 1,
    mission: 0,
    progress: 0,
    score: 0,
    clock: 2 * 3600 + 7 * 60,
    hold: null,
    card: null,
    cleared: false,
    fx: [],
    shake: 0,
    nearLamp: false,
    objective: null,
    crime: null,
    crimeTimer: 25,
    heat: 0,
    radio: "2:07 a.m. You were walking home from Umbra Consolidated.",
    shardsGot: [],
    lampsDrunk: [],
    getawayT: 75,
    beamLen: 0,
    beaming: false,
    said: 0,
    slam: 0,
  };
  seedAmbient(w);
  beginMission(w, 0);
  return w;
}

function spawn(w: World, partial: Omit<Ent, "id" | "alive">): Ent {
  const e: Ent = { ...partial, id: w.nextId++, alive: true };
  w.ents.push(e);
  return e;
}

function seedAmbient(w: World) {
  for (let i = 0; i < 14; i++) {
    const road = ROADS[i % ROADS.length]!;
    const t = road.min + ((i * 47) % Math.max(1, road.max - road.min));
    const alongX = road.axis === "x";
    const side = i % 2 === 0 ? 8 : -8;
    spawn(w, {
      kind: "ped",
      x: alongX ? t : road.fixed + side,
      y: 0,
      z: alongX ? road.fixed + side : t,
      yaw: i % 2 === 0 ? -Math.PI / 2 : Math.PI / 2,
      vx: alongX ? (i % 2 === 0 ? 2.2 : -2.2) : 0,
      vy: 0,
      vz: alongX ? 0 : i % 2 === 0 ? 2.2 : -2.2,
      hp: 30,
      maxHp: 30,
      r: 0.45,
      h: 1.7,
      tag: "ped",
      timer: 0,
      extra: side,
      extra2: i,
    });
  }
  for (let i = 0; i < 10; i++) {
    const road = ROADS[(i * 3) % ROADS.length]!;
    const t = road.min + 20 + ((i * 61) % Math.max(1, road.max - road.min - 40));
    const dir = i % 2 === 0 ? 1 : -1;
    const alongX = road.axis === "x";
    spawn(w, {
      kind: "car",
      x: alongX ? t : road.fixed,
      y: 0,
      z: alongX ? road.fixed : t,
      yaw: alongX ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : dir > 0 ? 0 : Math.PI,
      vx: alongX ? dir * (9 + (i % 4)) : 0,
      vy: 0,
      vz: alongX ? 0 : dir * (9 + (i % 4)),
      hp: 48,
      maxHp: 48,
      r: 1.3,
      h: 1.2,
      tag: "traffic",
      timer: 0,
      extra: dir,
      extra2: ROADS.indexOf(road),
    });
  }
  const roofs = [...BUILDINGS].filter((b) => b.h > 14 && b.h < 60);
  for (let i = 0; i < 12; i++) {
    const b = roofs[(i * 5) % roofs.length]!;
    spawn(w, {
      kind: "shard",
      x: b.x + ((i % 5) - 2) * 2,
      y: b.h + 0.6,
      z: b.z + ((i % 3) - 1) * 2,
      yaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: 1,
      maxHp: 1,
      r: 0.8,
      h: 0.6,
      tag: "shard",
      timer: 0,
      extra: i,
      extra2: 0,
    });
  }
}

export function beginMission(w: World, index: number) {
  for (const e of w.ents) {
    if (e.tag.startsWith("m")) e.alive = false;
  }
  w.mission = index;
  w.progress = 0;
  w.said = 0;
  w.lampsDrunk = [];
  const info = MISSIONS[index];
  if (info) w.radio = info.lead;
  if (index === 2) {
    const a = { x: 0 * 70 + 35, z: 2 * 70 + 35 };
    const b = { x: -2 * 70 + 35, z: 2 * 70 + 35 };
    const spots = [
      { x: a.x + 14, z: a.z + 6 },
      { x: a.x - 12, z: a.z - 4 },
      { x: b.x + 6, z: b.z + 8 },
    ];
    for (const s of spots) {
      spawn(w, {
        kind: "fire",
        x: s.x,
        y: 0,
        z: s.z,
        yaw: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: 1,
        maxHp: 1,
        r: 1.4,
        h: 2,
        tag: "m-fire",
        timer: 0,
        extra: 0,
        extra2: 0,
      });
    }
    spawn(w, rubble(a.x + 4, a.z - 10));
    spawn(w, rubble(b.x - 6, b.z + 2));
  } else if (index === 3) {
    for (let i = 0; i < 4; i++) {
      spawn(w, {
        kind: "van",
        x: -200 + i * 48,
        y: 0,
        z: 0,
        yaw: -Math.PI / 2,
        vx: 11,
        vy: 0,
        vz: 0,
        hp: 96,
        maxHp: 96,
        r: 1.8,
        h: 1.8,
        tag: "m-van",
        timer: 0.4 * i,
        extra: 1,
        extra2: 0,
      });
    }
  } else if (index === 4) {
    const roofs = [...BUILDINGS].filter((b) => b.h > 18 && b.h < 58).sort((p, q) => q.h - p.h);
    const picks = [roofs[0], roofs[4], roofs[8]].filter(Boolean);
    for (const b of picks) {
      spawn(w, {
        kind: "sniper",
        x: b!.x,
        y: b!.h,
        z: b!.z,
        yaw: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: 34,
        maxHp: 34,
        r: 0.5,
        h: 1.7,
        tag: "m-sniper",
        timer: 0.6,
        extra: 0,
        extra2: 0,
      });
    }
  } else if (index === 5) {
    w.getawayT = 75;
    spawn(w, {
      kind: "car",
      x: -160,
      y: 0,
      z: 70,
      yaw: -Math.PI / 2,
      vx: 26,
      vy: 0,
      vz: 0,
      hp: 80,
      maxHp: 80,
      r: 1.5,
      h: 1.2,
      tag: "m-getaway",
      timer: 0,
      extra: 1,
      extra2: 0,
    });
  } else if (index === 6) {
    const hx = WORLD_MIN + 36;
    const hz = -20;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spawn(w, {
        kind: "drone",
        x: hx + Math.cos(a) * 18,
        y: 11,
        z: hz + Math.sin(a) * 18,
        yaw: 0,
        vx: hx,
        vy: 0,
        vz: hz,
        hp: 26,
        maxHp: 26,
        r: 0.8,
        h: 0.6,
        tag: "m-drone",
        timer: i * 0.2,
        extra: a,
        extra2: 18,
      });
    }
  } else if (index === 7) {
    spawn(w, {
      kind: "boss",
      x: PLAZA.x,
      y: 0,
      z: PLAZA.z,
      yaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: 520,
      maxHp: 520,
      r: 3.4,
      h: 7.2,
      tag: "m-boss",
      timer: 2.2,
      extra: 0,
      extra2: 0,
    });
  }
  placeObjective(w);
}

function rubble(x: number, z: number): Omit<Ent, "id" | "alive"> {
  return {
    kind: "rubble",
    x,
    y: 0,
    z,
    yaw: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    hp: 42,
    maxHp: 42,
    r: 1.2,
    h: 1.4,
    tag: "m-rubble",
    timer: 0,
    extra: 0,
    extra2: 0,
  };
}

function placeObjective(w: World) {
  if (w.cleared) {
    if (w.crime) {
      w.objective = { x: w.crime.x, z: w.crime.z, label: "Distress — someone is getting worked over" };
    } else {
      w.objective = null;
    }
    return;
  }
  const m = w.mission;
  if (m === 0) w.objective = { x: CRATER.x, z: CRATER.z, label: MISSIONS[0]!.lead };
  else if (m === 1) w.objective = { x: CRATER.x + 70, z: CRATER.z, label: MISSIONS[1]!.lead };
  else if (m === 2) {
    const f = w.ents.find((e) => e.alive && (e.tag === "m-fire" || e.tag === "m-rubble"));
    w.objective = f
      ? { x: f.x, z: f.z, label: MISSIONS[2]!.lead }
      : { x: CRATER.x, z: CRATER.z, label: MISSIONS[2]!.lead };
  } else if (m === 3 || m === 4 || m === 5 || m === 6) {
    const e = w.ents.find((en) => en.alive && en.tag.startsWith("m"));
    const info = MISSIONS[m]!;
    w.objective = e ? { x: e.x, z: e.z, label: info.lead } : { x: PLAZA.x, z: PLAZA.z, label: info.lead };
  } else if (m === 7) {
    w.objective = { x: PLAZA.x, z: PLAZA.z, label: MISSIONS[7]!.lead };
  }
}

function lampIndex(x: number, y: number, z: number) {
  if (y > 5.5) return -1;
  let best = -1;
  let bestD = 7.2;
  for (let i = 0; i < LAMPS.length; i++) {
    const l = LAMPS[i]!;
    const d = hypot(x - l.x, z - l.z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function hurtPlayer(w: World, dmg: number) {
  const p = w.player;
  if (p.invuln > 0 || w.hold) return;
  const shield = p.lumen > 8 ? 0.2 : 1;
  p.hp -= dmg * shield;
  p.hurt = 0.25;
  p.healCd = 3.5;
  p.invuln = Math.max(p.invuln, 0.12);
  w.shake = Math.max(w.shake, 0.2);
  if (p.hp <= 0) {
    p.hp = 0;
    w.hold = "down";
    w.card = {
      kind: "down",
      title: "Lights out",
      body:
        p.lumen <= 0
          ? "The core went dark and the street remembered you are 24 and breakable. A lamp is still humming. Get under it."
          : "Even borrowed invulnerability has a ceiling. Breathe. The ward is still there.",
    };
  }
}

function onDestroyed(w: World, e: Ent) {
  w.fx.push({ kind: "boom", x: e.x, y: e.y + 1, z: e.z, mag: e.kind === "boss" ? 2 : 1 });
  w.shake = Math.max(w.shake, e.kind === "boss" ? 0.7 : 0.28);
  if (e.tag === "traffic") {
    w.heat = Math.min(6, w.heat + 1);
    w.score += 5;
    return;
  }
  if (e.tag === "hunter") {
    w.heat = Math.max(0, w.heat - 0.45);
    w.score += 40;
    return;
  }
  if (e.tag === "crime") {
    w.score += 40;
    if (w.crime) {
      w.crime.left -= 1;
      if (w.crime.left <= 0) {
        w.score += 120;
        w.radio = "They're running. The block exhales.";
        w.crime = null;
        w.crimeTimer = 36;
      }
    }
    return;
  }
  if (e.tag === "m-rubble") {
    w.progress += 1;
    w.score += 60;
    w.radio = "She's out. One less weight on the street.";
  } else if (e.tag === "m-van") {
    w.progress += 1;
    w.score += 90;
  } else if (e.tag === "m-sniper") {
    w.progress += 1;
    w.score += 80;
  } else if (e.tag === "m-drone") {
    w.progress += 1;
    w.score += 50;
  } else if (e.tag === "m-getaway") {
    w.progress = 1;
    w.score += 200;
  } else if (e.tag === "m-boss") {
    w.cleared = true;
    w.score += 1000;
    w.hold = "ending";
    w.card = {
      kind: "ending",
      title: "The lamps come back",
      body: "The spire goes dark one window at a time. Marrow is scrap in a suit he had tailored. Umbra still owns the building. You still have a badge in a pocket that survived a meteor. The ward thinks the gold thing in the sky is a story. Fly until the light runs out — then stand under a lamp like everyone else.",
    };
    w.objective = null;
  }
}

function killEnt(w: World, e: Ent) {
  if (!e.alive) return;
  e.alive = false;
  e.hp = 0;
  onDestroyed(w, e);
}

function damageEnt(w: World, e: Ent, dmg: number) {
  if (!e.alive) return;
  if (e.kind === "ped" || e.kind === "shard" || e.kind === "fire") return;
  e.hp -= dmg;
  if (e.hp <= 0) killEnt(w, e);
}

function shoot(w: World, e: Ent, dmg: number, speed: number) {
  const fx = -Math.sin(e.yaw);
  const fz = -Math.cos(e.yaw);
  const bolts = w.ents.reduce((n, x) => n + (x.alive && x.kind === "bolt" ? 1 : 0), 0);
  if (bolts > 36) return;
  spawn(w, {
    kind: "bolt",
    x: e.x + fx * (e.r + 0.4),
    y: e.y + e.h * 0.7,
    z: e.z + fz * (e.r + 0.4),
    yaw: e.yaw,
    vx: fx * speed,
    vy: 0,
    vz: fz * speed,
    hp: 1,
    maxHp: 1,
    r: 0.25,
    h: 0.25,
    tag: "bolt",
    timer: 2.4,
    extra: dmg,
    extra2: 0,
  });
}

function missile(w: World, e: Ent) {
  const dx = w.player.x - e.x;
  const dz = w.player.z - e.z;
  const d = Math.max(0.001, hypot(dx, dz));
  spawn(w, {
    kind: "missile",
    x: e.x,
    y: e.y + 4,
    z: e.z,
    yaw: faceYaw(dx, dz),
    vx: (dx / d) * 10,
    vy: 0,
    vz: (dz / d) * 10,
    hp: 1,
    maxHp: 1,
    r: 0.45,
    h: 0.45,
    tag: "m-missile",
    timer: 5,
    extra: 16,
    extra2: 0,
  });
}

function tryComplete(w: World) {
  if (w.hold || w.cleared) return;
  const m = w.mission;
  let done = false;
  if (m === 0) done = hypot(w.player.x - CRATER.x, w.player.z - CRATER.z) < 8 && w.player.y < 4;
  else if (m === 1) done = w.progress >= 3;
  else if (m === 2) done = w.progress >= 5;
  else if (m === 3) done = w.progress >= 4;
  else if (m === 4) done = w.progress >= 3;
  else if (m === 5) done = w.progress >= 1;
  else if (m === 6) done = w.progress >= 8;
  else if (m === 7) done = false;
  if (!done) return;
  const info = MISSIONS[m]!;
  w.score += 250;
  w.hold = "complete";
  w.card = { kind: "complete", title: info.title, body: info.done };
  w.player.lumen = Math.min(LUMEN_MAX, w.player.lumen + 30);
  w.player.hp = Math.min(100, w.player.hp + 20);
}

export function acknowledge(w: World): "play" | "ending" {
  const kind = w.card?.kind;
  w.card = null;
  if (kind === "down") {
    respawn(w);
    w.hold = null;
    return "play";
  }
  if (kind === "ending") {
    w.hold = null;
    w.cleared = true;
    w.radio = "The ward is yours until the lumen runs out.";
    return "play";
  }
  if (kind === "complete") {
    const next = w.mission + 1;
    w.hold = null;
    if (next <= 7) beginMission(w, next);
    return "play";
  }
  w.hold = null;
  return "play";
}

function respawn(w: World) {
  let best = LAMPS[0]!;
  let bestD = Infinity;
  for (const l of LAMPS) {
    const d = hypot(l.x - w.player.x, l.z - w.player.z);
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  w.player.x = best.x + 3;
  w.player.z = best.z + 3;
  w.player.y = 0;
  w.player.vy = 0;
  w.player.speed = 0;
  w.player.flying = false;
  w.player.hp = 72;
  w.player.lumen = 48;
  w.player.invuln = 2.2;
  if (w.mission === 7) {
    for (const e of w.ents) {
      if (e.kind === "missile") e.alive = false;
      if (e.tag === "m-boss") {
        e.alive = true;
        e.hp = e.maxHp;
        e.x = PLAZA.x;
        e.z = PLAZA.z;
        e.y = 0;
      }
    }
  }
  w.radio = "Under a lamp. Borrow a little more light. Get up.";
}

function playerWeapons(w: World, input: Input, dt: number) {
  const p = w.player;
  p.punchCd = Math.max(0, p.punchCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  w.beaming = false;
  w.beamLen = 0;
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);

  if (input.dash && p.dashCd <= 0 && p.lumen > 6) {
    p.speed = Math.max(p.speed, 64);
    p.lumen -= 7;
    p.dashCd = 1.15;
    p.invuln = Math.max(p.invuln, 0.28);
    w.fx.push({ kind: "spark", x: p.x, y: p.y + 1, z: p.z, mag: 1 });
  }

  if (input.punch && p.punchCd <= 0) {
    p.punchCd = 0.42;
    w.fx.push({ kind: "ring", x: p.x + fx * 1.5, y: p.y + 1, z: p.z + fz * 1.5, mag: 0.6 });
    w.shake = Math.max(w.shake, 0.12);
    const py = p.y + 1.2;
    for (const e of w.ents) {
      if (!e.alive) continue;
      if (e.kind === "bolt" || e.kind === "fire" || e.kind === "shard") continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dy = e.y + e.h * 0.5 - py;
      const dist = Math.hypot(dx, dz);
      if (dist > 8) continue;
      if (Math.abs(dy) > 4.2) continue;
      const dot = dist < 1.6 ? 1 : (dx * fx + dz * fz) / dist;
      if (dot < 0.25) continue;
      if (e.kind === "ped") {
        e.timer = 0.8;
        w.radio = "They're not the job.";
        continue;
      }
      let dmg = 40;
      if (e.kind === "boss") dmg = e.hp / e.maxHp < 0.32 ? 18 : 26;
      if (e.kind === "missile") dmg = 10;
      damageEnt(w, e, dmg);
    }
  }

  if (input.beam && p.lumen > 0.4) {
    w.beaming = true;
    let best: Ent | null = null;
    let bestDist = 42;
    const py = p.y + 1.45;
    for (const e of w.ents) {
      if (!e.alive) continue;
      if (e.kind === "ped" || e.kind === "shard" || e.kind === "bolt") continue;
      const dx = e.x - p.x;
      const dy = e.y + e.h * 0.45 - py;
      const dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist || dist < 0.2) continue;
      const horiz = (dx * fx + dz * fz) / dist;
      if (horiz < 0.9) continue;
      if (Math.abs(dy) > 6 + dist * 0.25) continue;
      best = e;
      bestDist = dist;
    }
    w.beamLen = best ? bestDist : 36;
    if (best) {
      let dmg = 52 * dt;
      if (best.kind === "boss" && best.hp / best.maxHp < 0.32) dmg *= 2.4;
      if (best.kind === "fire") {
        best.extra += dt * 1.7;
        if (best.extra >= 1) {
          best.alive = false;
          w.progress += 1;
          w.score += 40;
          w.fx.push({ kind: "spark", x: best.x, y: 1, z: best.z, mag: 1 });
          w.radio = "Fire's out.";
        }
      } else {
        damageEnt(w, best, dmg);
      }
    } else {
      for (const e of w.ents) {
        if (!e.alive || e.kind !== "fire") continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 20) continue;
        const horiz = (dx * fx + dz * fz) / Math.max(0.001, dist);
        if (horiz < 0.9) continue;
        e.extra += dt * 1.7;
        w.beamLen = dist;
        if (e.extra >= 1) {
          e.alive = false;
          w.progress += 1;
          w.score += 40;
          w.fx.push({ kind: "spark", x: e.x, y: 1, z: e.z, mag: 1 });
          w.radio = "Fire's out.";
        }
        break;
      }
    }
  }
}

function integratePlayer(w: World, input: Input, dt: number) {
  const p = w.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  p.healCd = Math.max(0, p.healCd - dt);
  const airborne = p.y > 1.15;
  const turn = airborne ? 1.75 : 2.85;
  const reverse = p.speed >= 0 ? 1 : -1;
  p.yaw += input.steer * turn * reverse * dt;
  const max = airborne ? 48 : 15.5;
  const accel = airborne ? 38 : 24;
  if (input.throttle === 0) p.speed = moveToward(p.speed, 0, 22 * dt);
  else {
    const target = input.throttle > 0 ? max : -max * 0.45;
    p.speed = moveToward(p.speed, target, accel * dt);
  }
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);
  let nx = p.x + fx * p.speed * dt;
  let nz = p.z + fz * p.speed * dt;
  const resolved = resolveXZ(nx, nz, p.y, 0.7);
  nx = resolved.x;
  nz = resolved.z;

  if (p.lumen <= 0) {
    p.lumen = 0;
    p.flying = false;
  } else if (input.up) {
    p.flying = true;
    p.vy += 26 * dt;
    if (p.vy < 8) p.vy = 8;
    if (p.vy > 18) p.vy = 18;
  } else if (input.down) {
    p.vy -= 30 * dt;
    if (p.vy < -24) p.vy = -24;
  } else if (!airborne) {
    p.vy -= 38 * dt;
    p.flying = false;
  } else {
    p.vy = moveToward(p.vy, 0, 16 * dt);
    p.vy -= 1.5 * dt;
    p.flying = true;
  }

  let ny = p.y + p.vy * dt;
  const gh = groundHeight(nx, nz);
  if (ny <= gh && p.y + 0.05 >= gh) {
    if (p.vy < -10) w.shake = Math.max(w.shake, 0.18);
    ny = gh;
    p.vy = 0;
    p.flying = false;
  }
  if (ny < 0) {
    ny = 0;
    p.vy = 0;
    p.flying = false;
  }
  p.x = nx;
  p.y = ny;
  p.z = nz;

  let drain = 0;
  if (p.y > 1.15) drain += 4.4;
  if (input.beam && p.lumen > 0) drain += 11;
  p.lumen = Math.max(0, p.lumen - drain * dt);

  w.nearLamp = lampIndex(p.x, p.y, p.z) >= 0;
  if (w.nearLamp) p.lumen = Math.min(LUMEN_MAX, p.lumen + 5.5 * dt);
  if (input.interact && w.nearLamp) {
    p.lumen = Math.min(LUMEN_MAX, p.lumen + 26);
    w.fx.push({ kind: "spark", x: p.x, y: p.y + 1, z: p.z, mag: 1.2 });
    const idx = lampIndex(p.x, p.y, p.z);
    if (w.mission === 1 && !w.cleared && idx >= 0 && !w.lampsDrunk.includes(idx)) {
      w.lampsDrunk.push(idx);
      w.progress = w.lampsDrunk.length;
    }
    w.radio = "Light in. The ache in your ribs eases.";
  }

  for (const e of w.ents) {
    if (!e.alive || e.kind !== "shard") continue;
    if (w.shardsGot.includes(e.extra)) {
      e.alive = false;
      continue;
    }
    if (Math.abs(e.y - p.y) < 3 && hypot(e.x - p.x, e.z - p.z) < 1.6) {
      e.alive = false;
      w.shardsGot.push(e.extra);
      p.lumen = Math.min(LUMEN_MAX, p.lumen + 28);
      w.score += 30;
      w.fx.push({ kind: "spark", x: e.x, y: e.y, z: e.z, mag: 1.3 });
      w.radio = `Aurelite shard ${w.shardsGot.length}/12. The crater is still paying rent.`;
    }
  }

  if (p.healCd <= 0 && p.lumen > 40 && p.hp < 100 && p.hp > 0) {
    p.hp = Math.min(100, p.hp + 6 * dt);
  }
}

function ai(w: World, dt: number) {
  const p = w.player;
  for (const e of w.ents) {
    if (!e.alive) continue;
    if (e.kind === "ped") {
      if (e.timer > 0) {
        e.timer -= dt;
        continue;
      }
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (e.x < WORLD_MIN + 6 || e.x > WORLD_MAX - 6) e.vx *= -1;
      if (e.z < WORLD_MIN + 6 || e.z > WORLD_MAX - 6) e.vz *= -1;
      e.yaw = Math.abs(e.vx) > Math.abs(e.vz) ? (e.vx > 0 ? -Math.PI / 2 : Math.PI / 2) : e.vz > 0 ? 0 : Math.PI;
      continue;
    }
    if (e.kind === "car" && e.tag === "traffic") {
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (e.x < WORLD_MIN + 8 || e.x > WORLD_MAX - 8) {
        e.vx *= -1;
        e.yaw += Math.PI;
      }
      if (e.z < WORLD_MIN + 8 || e.z > WORLD_MAX - 8) {
        e.vz *= -1;
        e.yaw += Math.PI;
      }
      if (hypot(e.x - p.x, e.z - p.z) < e.r + 0.8 && p.y < 2) {
        damageEnt(w, e, 20);
        if (Math.abs(p.speed) > 20) p.speed *= 0.6;
      }
      continue;
    }
    if (e.kind === "van" || (e.kind === "car" && e.tag === "m-getaway")) {
      const speed = e.tag === "m-getaway" ? 24 : 12;
      e.x += e.extra * speed * dt;
      if (e.x > WORLD_MAX - 16) e.extra = -1;
      if (e.x < WORLD_MIN + 16) e.extra = 1;
      e.yaw = e.extra > 0 ? -Math.PI / 2 : Math.PI / 2;
      e.timer -= dt;
      const d = hypot(e.x - p.x, e.z - p.z);
      if (e.timer <= 0 && d < 34 && p.y < 8) {
        e.timer = e.tag === "m-getaway" ? 1.1 : 1.5;
        const old = e.yaw;
        e.yaw = faceYaw(p.x - e.x, p.z - e.z);
        shoot(w, e, 7, 34);
        e.yaw = old;
      }
      continue;
    }
    if (e.kind === "thug" || e.kind === "sniper") {
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = hypot(dx, dz);
      e.yaw = faceYaw(dx, dz);
      e.timer -= dt;
      const reach = e.kind === "sniper" ? 52 : 26;
      if (d < reach && Math.abs(p.y - e.y) < (e.kind === "sniper" ? 30 : 8)) {
        if (e.timer <= 0) {
          e.timer = e.kind === "sniper" ? 1.05 : 1.4;
          shoot(w, e, e.kind === "sniper" ? 9 : 7, e.kind === "sniper" ? 46 : 32);
        }
      } else if (e.kind === "thug") {
        const sp = 4.2;
        if (d > 0.4) {
          e.x += (dx / d) * sp * dt;
          e.z += (dz / d) * sp * dt;
          const r = resolveXZ(e.x, e.z, e.y, 0.4);
          e.x = r.x;
          e.z = r.z;
        }
      }
      continue;
    }
    if (e.kind === "drone") {
      if (e.tag === "hunter") {
        e.vx = moveToward(e.vx, p.x, 14 * dt);
        e.vz = moveToward(e.vz, p.z, 14 * dt);
      }
      e.extra += dt * (e.tag === "hunter" ? 1.3 : 0.7);
      const rad = e.extra2 || 16;
      e.x = e.vx + Math.cos(e.extra) * rad;
      e.z = e.vz + Math.sin(e.extra) * rad;
      e.y = (e.tag === "hunter" ? 8 : 11) + Math.sin(e.extra * 2) * 1.6;
      e.timer -= dt;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      e.yaw = faceYaw(dx, dz);
      if (e.timer <= 0 && hypot(dx, dz) < 46) {
        e.timer = e.tag === "hunter" ? 0.85 : 1.25;
        shoot(w, e, 6, 36);
      }
      continue;
    }
    if (e.kind === "boss") {
      bossStep(w, e, dt);
      continue;
    }
    if (e.kind === "bolt") {
      e.timer -= dt;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (e.timer <= 0) e.alive = false;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < 0.9 && Math.abs(e.y - (p.y + 1)) < 1.4) {
        e.alive = false;
        hurtPlayer(w, e.extra || 8);
      }
      continue;
    }
    if (e.kind === "missile") {
      e.timer -= dt;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dy = p.y + 1 - e.y;
      const d = Math.max(0.001, Math.hypot(dx, dy, dz));
      e.vx = moveToward(e.vx, (dx / d) * 22, 30 * dt);
      e.vy = moveToward(e.vy, (dy / d) * 22, 30 * dt);
      e.vz = moveToward(e.vz, (dz / d) * 22, 30 * dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      e.yaw = faceYaw(e.vx, e.vz);
      if (d < 1.4) {
        e.alive = false;
        w.fx.push({ kind: "boom", x: e.x, y: e.y, z: e.z, mag: 0.7 });
        hurtPlayer(w, 14);
      } else if (e.timer <= 0) {
        e.alive = false;
        w.fx.push({ kind: "boom", x: e.x, y: e.y, z: e.z, mag: 0.5 });
      }
    }
  }
}

function bossStep(w: World, e: Ent, dt: number) {
  const p = w.player;
  const dx = p.x - e.x;
  const dz = p.z - e.z;
  const d = Math.max(0.001, hypot(dx, dz));
  e.yaw = faceYaw(dx, dz);
  const phase = e.hp / e.maxHp;
  w.slam = Math.max(0, w.slam - dt);
  const leash = 22;
  if (phase > 0.62) {
    if (d > 14) {
      e.x += (dx / d) * 7 * dt;
      e.z += (dz / d) * 7 * dt;
    }
  } else if (phase > 0.3) {
    e.x += (PLAZA.x - e.x) * dt * 0.4;
    e.z += (PLAZA.z - e.z) * dt * 0.4;
    if (d < leash) w.player.lumen = Math.max(0, w.player.lumen - 11 * dt);
  } else {
    const side = -dz / d;
    const sideZ = dx / d;
    e.x += side * 9 * dt + (dx / d) * 2 * dt;
    e.z += sideZ * 9 * dt + (dz / d) * 2 * dt;
    if (d < 16) w.player.lumen = Math.max(0, w.player.lumen - 7 * dt);
  }
  if (hypot(e.x - PLAZA.x, e.z - PLAZA.z) > 36) {
    e.x += (PLAZA.x - e.x) * dt;
    e.z += (PLAZA.z - e.z) * dt;
  }
  e.timer -= dt;
  if (e.timer <= 0) {
    if (phase > 0.62) {
      e.timer = 3.1;
      w.slam = 0.7;
      w.fx.push({ kind: "ring", x: e.x, y: 0.2, z: e.z, mag: 2.2 });
      if (d < 11 && p.y < 3.2) hurtPlayer(w, 16);
      w.radio = "Plaza flash. Get off the asphalt.";
    } else if (phase > 0.3) {
      e.timer = 2.15;
      const base = e.yaw;
      for (let i = -2; i <= 2; i++) {
        e.yaw = base + i * 0.18;
        shoot(w, e, 8, 30);
      }
      e.yaw = base;
      if (w.said < 2) {
        w.said = 2;
        w.radio = "He's drinking the block. Stay wide and burn the chest.";
      }
    } else {
      e.timer = 1.55;
      missile(w, e);
      missile(w, e);
      if (w.said < 3) {
        w.said = 3;
        w.radio = "Core's open. The beam hurts him now. Don't let the light die.";
      }
    }
  }
  if (d < e.r + 0.7 && p.y < 4) hurtPlayer(w, 10 * dt);
}

function ambient(w: World, dt: number) {
  w.heat = Math.max(0, w.heat - 0.03 * dt);
  w.crimeTimer -= dt;
  if (!w.crime && w.crimeTimer <= 0 && (w.mission >= 2 || w.cleared)) {
    const road = ROADS[Math.floor(Math.abs(Math.sin(w.clock)) * ROADS.length) % ROADS.length]!;
    const t = (road.min + road.max) / 2 + Math.sin(w.score + 1) * 40;
    const alongX = road.axis === "x";
    const x = alongX ? t : road.fixed + 8;
    const z = alongX ? road.fixed + 8 : t;
    w.crime = { x, z, left: 2 };
    for (let i = 0; i < 2; i++) {
      spawn(w, {
        kind: "thug",
        x: x + i * 2,
        y: 0,
        z: z,
        yaw: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: 36,
        maxHp: 36,
        r: 0.5,
        h: 1.7,
        tag: "crime",
        timer: 0.3,
        extra: 0,
        extra2: 0,
      });
    }
    w.radio = "Distress call. Two streets over — somebody is on the ground.";
  }
  const hunters = w.ents.filter((e) => e.alive && e.tag === "hunter").length;
  if (w.heat >= 3 && hunters < 3) {
    const a = Math.random() * Math.PI * 2;
    spawn(w, {
      kind: "drone",
      x: w.player.x + Math.cos(a) * 24,
      y: 9,
      z: w.player.z + Math.sin(a) * 24,
      yaw: 0,
      vx: w.player.x,
      vy: 0,
      vz: w.player.z,
      hp: 28,
      maxHp: 28,
      r: 0.8,
      h: 0.6,
      tag: "hunter",
      timer: 0.4,
      extra: a,
      extra2: 14,
    });
    w.radio = "Umbra security has your heat. Drones up.";
  }
  if (w.mission === 5 && !w.hold && !w.cleared) {
    const live = w.ents.some((e) => e.alive && e.tag === "m-getaway");
    if (live) {
      w.getawayT -= dt;
      if (w.getawayT <= 0) {
        w.getawayT = 75;
        const g = w.ents.find((e) => e.tag === "m-getaway" && e.alive);
        if (g) {
          g.hp = g.maxHp;
          g.x = -160;
          g.extra = 1;
        }
        w.radio = "He looped you. Cut across the roofs and meet him on Halden.";
      }
    }
  }
}

export function step(w: World, input: Input, dt: number) {
  if (w.hold) return;
  w.clock += dt * 5;
  w.shake = Math.max(0, w.shake - dt * 1.4);
  integratePlayer(w, input, dt);
  playerWeapons(w, input, dt);
  ai(w, dt);
  ambient(w, dt);
  if (w.ents.length > 180) {
    w.ents = w.ents.filter((e) => e.alive || e.kind === "boss");
  }
  tryComplete(w);
  if (!w.hold) placeObjective(w);
}

export function bossVitals(w: World) {
  const b = w.ents.find((e) => e.alive && e.kind === "boss");
  if (!b) return null;
  return { hp: b.hp, max: b.maxHp };
}

export function missionLabel(w: World) {
  if (w.cleared) return w.objective?.label ?? "The ward is quiet. Fly while the lamps owe you.";
  const info = MISSIONS[w.mission];
  return w.objective?.label ?? info?.lead ?? "";
}

export function missionTitle(w: World) {
  if (w.cleared) return "After the Spire";
  return MISSIONS[w.mission]?.title ?? "";
}

export function progressLine(w: World) {
  if (w.cleared) {
    return w.crime ? `Distress ${2 - w.crime.left}/2` : `Shards ${w.shardsGot.length}/12`;
  }
  const m = w.mission;
  if (m === 1) return `Lamps drunk ${Math.min(3, w.progress)}/3`;
  if (m === 2) return `Cleared ${Math.min(5, w.progress)}/5`;
  if (m === 3) return `Vans ${Math.min(4, w.progress)}/4`;
  if (m === 4) return `Nests ${Math.min(3, w.progress)}/3`;
  if (m === 5) return `Getaway ${Math.max(0, Math.ceil(w.getawayT))}s`;
  if (m === 6) return `Drones ${Math.min(8, w.progress)}/8`;
  if (m === 7) {
    const b = bossVitals(w);
    return b ? `Marrow ${Math.ceil((b.hp / b.max) * 100)}%` : "Spire";
  }
  return "Crater";
}

export function saveWorld(w: World) {
  const data: Save = {
    mission: w.mission,
    score: w.score,
    shardsGot: w.shardsGot,
    cleared: w.cleared,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* private mode */
  }
}

export function loadSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Save;
    if (typeof data.mission !== "number") return null;
    return data;
  } catch {
    return null;
  }
}

export function applySave(w: World, save: Save) {
  w.score = save.score || 0;
  w.shardsGot = Array.isArray(save.shardsGot) ? save.shardsGot : [];
  w.cleared = !!save.cleared;
  for (const e of w.ents) {
    if (e.kind === "shard" && w.shardsGot.includes(e.extra)) e.alive = false;
  }
  if (w.cleared) {
    w.mission = 7;
    w.radio = "You already broke the spire. The ward kept the story.";
    w.hold = null;
    return;
  }
  const m = Math.max(0, Math.min(7, save.mission));
  beginMission(w, m);
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function clockLabel(seconds: number) {
  const s = Math.floor(seconds) % (24 * 3600);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${m.toString().padStart(2, "0")}`;
}
