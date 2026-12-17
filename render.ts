import * as THREE from "three";
import {
  BUILDINGS,
  CRATER,
  LAMPS,
  PLAZA,
  ROADS,
  WORLD_MAX,
  WORLD_MIN,
} from "./city";
import type { Ent, World } from "./sim";

const CRIMSON = 0xb4332c;
const GOLD = 0xe4b15a;
const NIGHT = 0x0c1018;

export type View = {
  update: (w: World, dt: number, mode: string) => void;
  resize: () => void;
  dispose: () => void;
};

export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setClearColor(NIGHT, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 70, 340);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 700);
  camera.position.set(SPAWNISH.x, 18, SPAWNISH.z + 30);

  scene.add(new THREE.HemisphereLight(0x9bb4d0, 0x1a120c, 0.72));
  const moon = new THREE.DirectionalLight(0xc5d4ee, 1.15);
  moon.position.set(-80, 140, 40);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 10;
  moon.shadow.camera.far = 320;
  moon.shadow.camera.left = -140;
  moon.shadow.camera.right = 140;
  moon.shadow.camera.top = 140;
  moon.shadow.camera.bottom = -140;
  scene.add(moon);
  scene.add(moon.target);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ color: 0x14171e, roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.95, metalness: 0 });
  const laneMat = new THREE.MeshStandardMaterial({
    color: GOLD,
    emissive: GOLD,
    emissiveIntensity: 0.15,
    roughness: 0.6,
  });
  for (const road of ROADS) {
    const len = road.max - road.min;
    const geo =
      road.axis === "x"
        ? new THREE.BoxGeometry(len, 0.06, 16)
        : new THREE.BoxGeometry(16, 0.06, len);
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.position.set(
      road.axis === "x" ? (road.min + road.max) / 2 : road.fixed,
      0.04,
      road.axis === "x" ? road.fixed : (road.min + road.max) / 2,
    );
    mesh.receiveShadow = true;
    scene.add(mesh);
    const laneGeo =
      road.axis === "x"
        ? new THREE.BoxGeometry(len, 0.02, 0.18)
        : new THREE.BoxGeometry(0.18, 0.02, len);
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.position.copy(mesh.position);
    lane.position.y = 0.09;
    scene.add(lane);
  }

  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(70, 0.2, 220),
    new THREE.MeshStandardMaterial({ color: 0x1a242c, roughness: 0.9 }),
  );
  dock.position.set(WORLD_MIN + 10, 0.05, -10);
  scene.add(dock);

  const windowTex = makeWindows();
  for (const b of BUILDINGS) {
    const map = windowTex.clone();
    map.needsUpdate = true;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, b.w / 7), Math.max(1, b.h / 8));
    map.offset.set((b.id % 7) * 0.13, (b.id % 5) * 0.17);
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: 0xc8c0b4,
      roughness: 0.82,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (b.h > 60) {
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.7, 10, 10),
        new THREE.MeshStandardMaterial({
          color: CRIMSON,
          emissive: CRIMSON,
          emissiveIntensity: 1.4,
        }),
      );
      beacon.position.set(b.x, b.h + 1.2, b.z);
      scene.add(beacon);
    }
  }

  const lampMat = new THREE.MeshStandardMaterial({
    color: GOLD,
    emissive: GOLD,
    emissiveIntensity: 1.1,
  });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.7, metalness: 0.4 });
  for (const l of LAMPS) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 6), poleMat);
    pole.position.set(l.x, 2.6, l.z);
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lampMat);
    bulb.position.set(l.x, 5.3, l.z);
    scene.add(bulb);
  }

  const crater = new THREE.Mesh(
    new THREE.CircleGeometry(7, 28),
    new THREE.MeshStandardMaterial({
      color: GOLD,
      emissive: GOLD,
      emissiveIntensity: 0.7,
      roughness: 0.4,
      metalness: 0.5,
    }),
  );
  crater.rotation.x = -Math.PI / 2;
  crater.position.set(CRATER.x, 0.12, CRATER.z);
  scene.add(crater);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(7.2, 9.4, 32),
    new THREE.MeshStandardMaterial({
      color: 0x6a4e28,
      emissive: GOLD,
      emissiveIntensity: 0.25,
      roughness: 1,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(CRATER.x, 0.13, CRATER.z);
  scene.add(ring);

  const plazaPad = new THREE.Mesh(
    new THREE.CircleGeometry(16, 32),
    new THREE.MeshStandardMaterial({ color: 0x2c241c, roughness: 0.8, metalness: 0.2 }),
  );
  plazaPad.rotation.x = -Math.PI / 2;
  plazaPad.position.set(PLAZA.x, 0.08, PLAZA.z);
  scene.add(plazaPad);

  const starsGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 800;
    starPos[i * 3 + 1] = 40 + Math.random() * 180;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 800;
  }
  starsGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xf3efe6, size: 0.7 })));

  const hero = buildHero();
  scene.add(hero.group);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.18, 1, 8),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9 }),
  );
  beam.visible = false;
  scene.add(beam);

  const marker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 70, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  marker.visible = false;
  scene.add(marker);

  const slamRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 11, 32),
    new THREE.MeshBasicMaterial({
      color: CRIMSON,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  slamRing.rotation.x = -Math.PI / 2;
  scene.add(slamRing);

  const meshes = new Map<number, THREE.Object3D>();
  const title = { a: 0 };
  const camTarget = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function syncEnts(w: World) {
    const alive = new Set<number>();
    for (const e of w.ents) {
      if (!e.alive) continue;
      alive.add(e.id);
      let obj = meshes.get(e.id);
      if (!obj) {
        obj = makeEnt(e);
        meshes.set(e.id, obj);
        scene.add(obj);
      }
      obj.position.set(e.x, e.y, e.z);
      obj.rotation.y = e.yaw + Math.PI;
      if (e.kind === "fire") {
        const s = 1 + Math.sin(performance.now() * 0.01 + e.id) * 0.12;
        obj.scale.set(s, 1 + e.extra, s);
      }
    }
    for (const [id, obj] of meshes) {
      if (!alive.has(id)) {
        scene.remove(obj);
        obj.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        meshes.delete(id);
      }
    }
  }

  function update(w: World, dt: number, mode: string) {
    syncEnts(w);
    const p = w.player;
    hero.group.position.set(p.x, p.y, p.z);
    hero.group.rotation.y = p.yaw + Math.PI;
    hero.group.visible = mode !== "title";
    hero.group.updateMatrixWorld();
    const capeYaw = p.yaw;
    const fx = -Math.sin(capeYaw);
    const fz = -Math.cos(capeYaw);
    hero.pushCape(p.x - fx * 0.35, p.y + 1.55, p.z - fz * 0.35, dt, p.speed);

    if (w.beaming && w.beamLen > 0.5 && mode === "play") {
      beam.visible = true;
      beam.scale.set(1, w.beamLen, 1);
      beam.position.set(p.x + fx * w.beamLen * 0.5, p.y + 1.45, p.z + fz * w.beamLen * 0.5);
      beam.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(fx, 0, fz).normalize(),
      );
    } else beam.visible = false;

    if (w.objective && mode !== "title") {
      marker.visible = true;
      marker.position.set(w.objective.x, 35, w.objective.z);
      marker.rotation.y += dt;
    } else marker.visible = false;

    const slamMat = slamRing.material as THREE.MeshBasicMaterial;
    if (w.slam > 0) {
      slamRing.position.set(PLAZA.x, 0.2, PLAZA.z);
      slamMat.opacity = Math.min(0.65, w.slam);
    } else slamMat.opacity = 0;

    for (const fxItem of w.fx) {
      burst(scene, fxItem.x, fxItem.y, fxItem.z, fxItem.kind === "boom" ? 12 : 7, fxItem.kind === "ring" ? CRIMSON : GOLD);
    }
    w.fx.length = 0;
    tickSparks(scene, dt);

    if (mode === "title") {
      title.a += dt * 0.18;
      camera.position.set(
        CRATER.x + Math.sin(title.a) * 46,
        20,
        CRATER.z + Math.cos(title.a) * 46,
      );
      camera.lookAt(CRATER.x, 2, CRATER.z);
    } else {
      const dist = p.y > 1.2 ? 15 : 11;
      const height = p.y > 1.2 ? 6.2 : 4.1;
      desired.set(p.x - fx * dist, p.y + height, p.z - fz * dist);
      const k = 1 - Math.exp(-4.5 * dt);
      camera.position.lerp(desired, k);
      look.set(p.x + fx * 6, p.y + 1.5, p.z + fz * 6);
      camTarget.lerp(look, k);
      camera.lookAt(camTarget);
      if (w.shake > 0) {
        camera.position.x += (Math.random() - 0.5) * w.shake * 0.8;
        camera.position.y += (Math.random() - 0.5) * w.shake * 0.5;
      }
    }
    moon.position.set(p.x - 40, 120, p.z + 20);
    moon.target.position.set(p.x, 0, p.z);
    moon.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  resize();
  return {
    update,
    resize,
    dispose() {
      renderer.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
    },
  };
}

const SPAWNISH = { x: 6, z: 3 * 70 + 22 };

function makeWindows() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  if (!g) {
    const t = new THREE.CanvasTexture(c);
    return t;
  }
  g.fillStyle = "#1a1612";
  g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 124; y += 12) {
    for (let x = 5; x < 60; x += 10) {
      const on = ((x * 13 + y * 7) % 17) > 5;
      if (!on) continue;
      g.fillStyle = (x + y) % 20 > 10 ? "#e6c27a" : "#8d5c34";
      g.fillRect(x, y, 6, 7);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHero() {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: CRIMSON, roughness: 0.42, metalness: 0.18 });
  const gold = new THREE.MeshStandardMaterial({
    color: GOLD,
    roughness: 0.32,
    metalness: 0.62,
    emissive: 0x6a4514,
    emissiveIntensity: 0.35,
  });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc48a6a, roughness: 0.72 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.38), red);
  torso.position.y = 1.35;
  torso.castShadow = true;
  group.add(torso);
  const chest = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), gold);
  chest.position.set(0, 1.48, 0.2);
  group.add(chest);
  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.32), red);
  hip.position.y = 0.86;
  group.add(hip);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.34), gold);
  belt.position.y = 1.0;
  group.add(belt);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.26), red);
    leg.position.set(s * 0.16, 0.42, 0);
    leg.castShadow = true;
    group.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.34), gold);
    boot.position.set(s * 0.16, 0.1, 0.02);
    group.add(boot);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.18), red);
    arm.position.set(s * 0.48, 1.32, 0);
    group.add(arm);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), gold);
    glove.position.set(s * 0.48, 0.96, 0.02);
    group.add(glove);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skin);
  head.position.y = 1.92;
  head.castShadow = true;
  group.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), dark);
  hair.scale.set(1, 0.7, 1);
  hair.position.y = 2.04;
  group.add(hair);

  const capes: THREE.Mesh[] = [];
  const trail: THREE.Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95 - i * 0.06, 0.32),
      new THREE.MeshStandardMaterial({
        color: GOLD,
        emissive: 0x8a6420,
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
        roughness: 0.45,
        metalness: 0.4,
      }),
    );
    seg.position.y = 1.5 - i * 0.22;
    group.add(seg);
    capes.push(seg);
    trail.push(new THREE.Vector3());
  }

  function pushCape(x: number, y: number, z: number, dt: number, speed: number) {
    trail[0]!.set(x, y, z);
    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1]!;
      const cur = trail[i]!;
      if (cur.lengthSq() === 0) cur.copy(prev);
      cur.lerp(prev, 1 - Math.exp(-10 * dt));
    }
    for (let i = 0; i < capes.length; i++) {
      const seg = capes[i]!;
      const point = trail[i]!;
      const local = group.worldToLocal(point.clone());
      const drag = 0.15 + speed * 0.01;
      seg.position.set(local.x, 1.55 - i * 0.2, local.z - drag - i * 0.08);
    }
  }

  return { group, pushCape };
}

function makeEnt(e: Ent): THREE.Object3D {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x3d4654, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: CRIMSON, roughness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({
    color: GOLD,
    emissive: GOLD,
    emissiveIntensity: 0.4,
    metalness: 0.5,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d939c, metalness: 0.7, roughness: 0.35 });
  if (e.kind === "ped" || e.kind === "thug" || e.kind === "sniper") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.7, 4, 8), e.kind === "ped" ? cloth : red);
    body.position.y = 1;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xc48a6a, roughness: 0.7 }),
    );
    head.position.y = 1.65;
    g.add(head);
    if (e.kind === "sniper") {
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), steel);
      gun.position.set(0.2, 1.3, 0.3);
      g.add(gun);
    }
  } else if (e.kind === "car" || e.kind === "van") {
    const color = e.tag === "m-getaway" ? 0x7a1e1a : e.kind === "van" ? 0x243028 : 0x3a4454;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(e.kind === "van" ? 2.4 : 2.1, e.kind === "van" ? 1.5 : 0.8, 1.15),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 }),
    );
    body.position.y = e.kind === "van" ? 0.9 : 0.55;
    body.castShadow = true;
    g.add(body);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.35, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x9ad0e6, roughness: 0.1, metalness: 0.2 }),
    );
    glass.position.set(0.3, e.kind === "van" ? 1.5 : 1.05, 0);
    g.add(glass);
  } else if (e.kind === "drone") {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), steel);
    core.position.y = 0.3;
    g.add(core);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), red);
    eye.position.set(0, 0.3, 0.35);
    g.add(eye);
  } else if (e.kind === "fire") {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 2.1, 8),
      new THREE.MeshStandardMaterial({
        color: 0xff7a2a,
        emissive: 0xff4d00,
        emissiveIntensity: 1.2,
      }),
    );
    flame.position.y = 1;
    g.add(flame);
  } else if (e.kind === "rubble") {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), steel);
    rock.position.y = 0.5;
    g.add(rock);
    const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.4, 3, 6), cloth);
    person.rotation.z = Math.PI / 2;
    person.position.set(0.4, 0.3, 0.2);
    g.add(person);
  } else if (e.kind === "shard") {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), gold);
    gem.position.y = 0.4;
    g.add(gem);
  } else if (e.kind === "boss") {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.6, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x2a2428, metalness: 0.75, roughness: 0.35 }),
    );
    body.position.y = 3.1;
    body.castShadow = true;
    g.add(body);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({
        color: GOLD,
        emissive: GOLD,
        emissiveIntensity: 0.9,
      }),
    );
    core.position.set(0, 3.4, 1.05);
    g.add(core);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.2), red);
    head.position.y = 6.1;
    g.add(head);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.4, 0.7), steel);
      arm.position.set(s * 2.1, 3.6, 0);
      g.add(arm);
    }
  } else if (e.kind === "bolt") {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb089 }),
    );
    g.add(b);
  } else if (e.kind === "missile") {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 6), red);
    m.rotation.x = Math.PI / 2;
    g.add(m);
  }
  return g;
}

const sparks: { mesh: THREE.Mesh; life: number }[] = [];

function burst(scene: THREE.Scene, x: number, y: number, z: number, n: number, color: number) {
  for (let i = 0; i < n; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 4, 4),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.position.set(x, y, z);
    mesh.userData.v = new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8);
    scene.add(mesh);
    sparks.push({ mesh, life: 0.45 });
  }
}

function tickSparks(scene: THREE.Scene, dt: number) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!;
    s.life -= dt;
    const v = s.mesh.userData.v as THREE.Vector3;
    s.mesh.position.addScaledVector(v, dt);
    v.y -= 12 * dt;
    if (s.life <= 0) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
      sparks.splice(i, 1);
    }
  }
}
