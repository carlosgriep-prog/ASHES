import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GameRenderer } from "./engine/Renderer";
import { MaterialFactory } from "./engine/MaterialFactory";
import { GeometryBuilder } from "./engine/GeometryBuilder";
import { Lighting, TorchLight } from "./engine/Lighting";
import { PostProcessing } from "./engine/PostProcessing";
import { Collision, type Circle, type Box } from "./engine/Collision";
import {
  createChest,
  createCampStone,
  createCampTent,
  createCampFire,
  createShrineStone,
  createShrineCrystal,
  CHEST_LOCAL,
} from "./engine/Structures";
import { bus } from "./core/EventBus";
import { fbm2, mulberry32 } from "./engine/Noise";
import { PlayerController } from "./player/PlayerController";
import { MobManager, type MobKind } from "./entities/Mobs";
import { Tutorial } from "./gameplay/Tutorial";
import { TOTAL, HOTBAR, type Stack } from "./gameplay/Inventory";
import {
  ITEMS,
  RECIPES,
  BUILD,
  EQUIP_SLOTS,
  SLOT_NAMES,
  type ItemId,
  type BuildPiece,
  type BuildId,
  type EquipSlot,
} from "./data/ItemData";
import { rollLoot, type StructKind, type LootItem } from "./data/LootTables";
import { MapSystem } from "./ui/MapSystem";

const gr = new GameRenderer(document.getElementById("app")!);
gr.renderer.toneMappingExposure = 1.5;
MaterialFactory.setAnisotropy(Math.min(gr.maxAnisotropy, 4));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  58,
  window.innerWidth / window.innerHeight,
  0.1,
  400
);
camera.position.set(8, 4, 12);
bus.on("renderer:resize", ({ width, height }) => {
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
});

const lighting = new Lighting(scene, gr.renderer);
lighting.setTimeOfDay(0.4);
const post = new PostProcessing(gr.renderer, scene, camera);
const collision = new Collision();

// ───────────────────────── Biomas ─────────────────────────
type BiomeId = "forest" | "plains" | "snow" | "swamp" | "desert" | "ash";
interface Biome {
  name: string;
  tint: [number, number, number]; // multiplica a textura do solo
  leaf: [number, number, number]; // multiplica a copa das árvores
  map: [number, number, number]; // cor no mapa
  trees: [number, number];
  rocks: [number, number];
  ore: number;
  bush: [number, number];
  ruin: number;
  mobs: [MobKind, number][];
}
const BIOMES: Record<BiomeId, Biome> = {
  forest: {
    name: "Floresta de Eldergrove",
    tint: [1, 1, 1],
    leaf: [1, 1, 1],
    map: [52, 76, 44],
    trees: [3, 5],
    rocks: [1, 3],
    ore: 0.3,
    bush: [0, 2],
    ruin: 0.04,
    mobs: [
      ["wolf", 0.4],
      ["bandit", 0.3],
      ["skeleton", 0.3],
    ],
  },
  plains: {
    name: "Planícies de Vhalor",
    tint: [1.5, 1.9, 0.8],
    leaf: [1.5, 1.7, 0.9],
    map: [112, 132, 64],
    trees: [0, 2],
    rocks: [1, 2],
    ore: 0.3,
    bush: [1, 3],
    ruin: 0.09,
    mobs: [
      ["bandit", 0.5],
      ["wolf", 0.3],
      ["skeleton", 0.2],
    ],
  },
  snow: {
    name: "Montanhas de Frostheim",
    tint: [6, 6.3, 6.8],
    leaf: [3.2, 3.4, 3.8],
    map: [225, 232, 240],
    trees: [0, 2],
    rocks: [2, 4],
    ore: 0.55,
    bush: [0, 1],
    ruin: 0.03,
    mobs: [
      ["wolf", 0.6],
      ["skeleton", 0.4],
    ],
  },
  swamp: {
    name: "Pântano de Morgrath",
    tint: [0.7, 1.05, 0.65],
    leaf: [0.55, 0.75, 0.5],
    map: [48, 70, 52],
    trees: [2, 4],
    rocks: [0, 1],
    ore: 0.15,
    bush: [0, 2],
    ruin: 0.03,
    mobs: [
      ["skeleton", 0.6],
      ["wolf", 0.3],
      ["bandit", 0.1],
    ],
  },
  desert: {
    name: "Deserto de Azhakar",
    tint: [5.5, 4.5, 2.9],
    leaf: [1, 1, 1],
    map: [196, 164, 102],
    trees: [0, 0],
    rocks: [2, 4],
    ore: 0.35,
    bush: [0, 0],
    ruin: 0.05,
    mobs: [
      ["skeleton", 0.6],
      ["bandit", 0.4],
    ],
  },
  ash: {
    name: "Terras de Ignar",
    tint: [0.55, 0.4, 0.4],
    leaf: [0.8, 0.55, 0.45],
    map: [86, 58, 52],
    trees: [0, 1],
    rocks: [2, 4],
    ore: 0.6,
    bush: [0, 0],
    ruin: 0.03,
    mobs: [
      ["skeleton", 0.5],
      ["bandit", 0.5],
    ],
  },
};
const ss = THREE.MathUtils.smoothstep;
function climate(x: number, z: number): [number, number] {
  return [
    fbm2(x * 0.0022 + 300, z * 0.0022 - 200, 0, 0, 3, 41),
    fbm2(x * 0.0022 - 500, z * 0.0022 + 700, 0, 0, 3, 43),
  ];
}
function biomeOf(x: number, z: number): BiomeId {
  if (x * x + z * z < 170 * 170) return "forest";
  const [T, M] = climate(x, z);
  if (T < 0.4) return "snow";
  if (T > 0.6) return M < 0.5 ? "desert" : "ash";
  if (M > 0.58) return "swamp";
  if (M < 0.42) return "plains";
  return "forest";
}

// ───────────────────────── Terreno ─────────────────────────
const height = (x: number, z: number): number => {
  const flat = ss(Math.hypot(x, z), 10, 38);
  const [T, M] = climate(x, z);
  const amp = THREE.MathUtils.clamp(
    1 +
      (1 - ss(T, 0.32, 0.45)) -
      0.55 * ss(M, 0.52, 0.62) -
      0.3 * (1 - ss(M, 0.38, 0.45)),
    0.35,
    2.2
  );
  return (
    (fbm2(x * 0.03 + 50, z * 0.03 + 50, 0, 0, 5, 7) - 0.4) * 22 * flat * amp
  );
};

const TSIZE = 220,
  TSEG = 110,
  TSNAP = 20;
const tg = new THREE.PlaneGeometry(TSIZE, TSIZE, TSEG, TSEG);
tg.rotateX(-Math.PI / 2);
tg.setAttribute(
  "color",
  new THREE.BufferAttribute(
    new Float32Array(tg.attributes.position.count * 3),
    3
  )
);
const baseXZ = (tg.attributes.position.array as Float32Array).slice();
const terrainMat = (
  MaterialFactory.get("soil") as THREE.MeshStandardMaterial
).clone();
terrainMat.vertexColors = true;
const terrain = new THREE.Mesh(tg, terrainMat);
terrain.receiveShadow = true;
terrain.frustumCulled = false;
scene.add(terrain);
let tcx = Infinity,
  tcz = Infinity;

function updateTerrain(px: number, pz: number): void {
  const cx = Math.round(px / TSNAP) * TSNAP,
    cz = Math.round(pz / TSNAP) * TSNAP;
  if (cx === tcx && cz === tcz) return;
  tcx = cx;
  tcz = cz;
  terrain.position.set(cx, 0, cz);
  const p = tg.attributes.position as THREE.BufferAttribute;
  const uv = tg.attributes.uv as THREE.BufferAttribute;
  const col = tg.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const wx = baseXZ[i * 3] + cx,
      wz = baseXZ[i * 3 + 2] + cz;
    p.setY(i, height(wx, wz));
    uv.setXY(i, wx / 8, -wz / 8);
    const t = BIOMES[biomeOf(wx, wz)].tint;
    col.setXYZ(i, t[0], t[1], t[2]);
  }
  p.needsUpdate = true;
  uv.needsUpdate = true;
  col.needsUpdate = true;
  tg.computeVertexNormals();
}

// ───────────────────────── Mundo em células ─────────────────────────
type NodeKind = "tree" | "rock" | "ore" | "bush";
const CELL = 40,
  RANGE = 2;
const HIT_R: Record<NodeKind, number> = {
  tree: 0.75,
  rock: 1.1,
  ore: 1.1,
  bush: 0.6,
};
interface Obj {
  x: number;
  z: number;
  s: number;
  yaw: number;
  v: number;
  hp: number;
  dead: boolean;
  t: [number, number, number];
}
interface Chest {
  x: number;
  z: number;
  yoff: number;
  yaw: number;
  opened: boolean;
  seed: number;
  kind: StructKind;
  loot: LootItem[] | null;
}
interface Struct {
  x: number;
  z: number;
  s: number;
  yaw: number;
  kind: StructKind;
  chest: Chest;
}
interface CellData {
  trees: Obj[];
  rocks: Obj[];
  ores: Obj[];
  bushes: Obj[];
  structs: Struct[];
}
const cellCache = new Map<string, CellData>();
const mkObj = (
  x: number,
  z: number,
  s: number,
  yaw: number,
  v: number,
  hp: number,
  t: [number, number, number] = [1, 1, 1]
): Obj => ({ x, z, s, yaw, v, hp, dead: false, t });

function lw(
  o: { x: number; z: number; yaw: number },
  lx: number,
  lz: number
): { x: number; z: number } {
  const c = Math.cos(o.yaw),
    s = Math.sin(o.yaw);
  return { x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c };
}
function mkStruct(
  kind: StructKind,
  x: number,
  z: number,
  yaw: number,
  s: number
): Struct {
  const off = CHEST_LOCAL[kind];
  const p = lw({ x, z, yaw }, off.x * s, off.z * s);
  const seed =
    (Math.imul(Math.round(x * 10), 73856093) ^
      Math.imul(Math.round(z * 10), 19349663)) >>>
    0;
  return {
    x,
    z,
    s,
    yaw,
    kind,
    chest: {
      x: p.x,
      z: p.z,
      yoff: off.y,
      yaw,
      opened: false,
      seed,
      kind,
      loot: null,
    },
  };
}

const FIXED_TREES: [number, number, number, number, number][] = [
  [4, 15, 1.1, 0.3, 0],
  [-7, 16, 1, 2, 1],
  [11, 12, 1.2, 4, 2],
];
const FIXED_ROCKS: [number, number, number, number, number][] = [
  [-6, 8, 1, 1, 0],
  [7, 5, 1.1, 2, 1],
];
const FIXED_ORES: [number, number, number, number, number][] = [
  [30, -18, 1, 0.5, 0],
];
const FIXED_BUSHES: [number, number][] = [
  [-3, 12],
  [9, 18],
  [-12, 4],
];
const FIXED_STRUCTS: [StructKind, number, number, number, number][] = [
  ["camp", 16, 24, 0.8, 1],
  ["ruin", -9, -6, 0.3, 1.2],
  ["shrine", -30, -24, 0.4, 1],
];

const rangeOf = (r: () => number, [a, b]: [number, number]) =>
  a + Math.floor(r() * (b - a + 1));

function getCell(cx: number, cz: number): CellData {
  const key = `${cx},${cz}`;
  const hit = cellCache.get(key);
  if (hit) return hit;
  const r = mulberry32(
    (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ 0x5bd1e995) >>> 0
  );
  const x0 = cx * CELL,
    z0 = cz * CELL;
  const c: CellData = {
    trees: [],
    rocks: [],
    ores: [],
    bushes: [],
    structs: [],
  };
  const B = BIOMES[biomeOf(x0 + CELL / 2, z0 + CELL / 2)];
  const nT = rangeOf(r, B.trees);
  for (let i = 0; i < nT; i++) {
    const x = x0 + r() * CELL,
      z = z0 + r() * CELL,
      s = 0.8 + r() * 0.7,
      yaw = r() * 6.283,
      v = Math.floor(r() * 4);
    if (Math.hypot(x, z) > 13)
      c.trees.push(mkObj(x, z, s, yaw, v, 4, BIOMES[biomeOf(x, z)].leaf));
  }
  const nR = rangeOf(r, B.rocks);
  for (let i = 0; i < nR; i++) {
    const x = x0 + r() * CELL,
      z = z0 + r() * CELL,
      s = 0.5 + r() * 1.6,
      yaw = r() * 6.283,
      v = Math.floor(r() * 3);
    if (Math.hypot(x, z) > 8) c.rocks.push(mkObj(x, z, s, yaw, v, 5));
  }
  const nB = rangeOf(r, B.bush);
  for (let i = 0; i < nB; i++) {
    const x = x0 + r() * CELL,
      z = z0 + r() * CELL,
      s = 0.9 + r() * 0.4,
      yaw = r() * 6.283;
    if (Math.hypot(x, z) > 8) c.bushes.push(mkObj(x, z, s, yaw, 0, 3));
  }
  const oreRoll = r(),
    ox = x0 + r() * CELL,
    oz = z0 + r() * CELL,
    oyaw = r() * 6.283,
    os = 0.9 + r() * 0.5;
  if (oreRoll < B.ore && Math.hypot(ox, oz) > 28)
    c.ores.push(mkObj(ox, oz, os, oyaw, 0, 6));
  const sRoll = r(),
    sx = x0 + r() * CELL,
    sz = z0 + r() * CELL,
    syaw = r() * 6.283;
  if (Math.hypot(sx, sz) > 30) {
    if (sRoll < B.ruin) c.structs.push(mkStruct("ruin", sx, sz, syaw, 1.2));
    else if (sRoll < B.ruin + 0.03)
      c.structs.push(mkStruct("camp", sx, sz, syaw, 1));
    else if (sRoll < B.ruin + 0.042)
      c.structs.push(mkStruct("shrine", sx, sz, syaw, 1));
  }

  const inCell = (x: number, z: number) =>
    Math.floor(x / CELL) === cx && Math.floor(z / CELL) === cz;
  for (const [x, z, s, y, v] of FIXED_TREES)
    if (inCell(x, z)) c.trees.push(mkObj(x, z, s, y, v, 4));
  for (const [x, z, s, y, v] of FIXED_ROCKS)
    if (inCell(x, z)) c.rocks.push(mkObj(x, z, s, y, v, 5));
  for (const [x, z, s, y, v] of FIXED_ORES)
    if (inCell(x, z)) c.ores.push(mkObj(x, z, s, y, v, 6));
  for (const [x, z] of FIXED_BUSHES)
    if (inCell(x, z)) c.bushes.push(mkObj(x, z, 1, x, 0, 3));
  for (const [k, x, z, y, s] of FIXED_STRUCTS)
    if (inCell(x, z)) c.structs.push(mkStruct(k, x, z, y, s));
  cellCache.set(key, c);
  return c;
}

function createBush(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number) => {
    const n = g.attributes.position.count,
      col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = r;
      col[i * 3 + 1] = gr;
      col[i * 3 + 2] = b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  };
  const blobs: [number, number, number, number][] = [
    [0, 0.45, 0, 0.55],
    [0.4, 0.35, 0.2, 0.4],
    [-0.35, 0.35, -0.15, 0.42],
    [0.1, 0.3, -0.4, 0.38],
  ];
  for (const [x, y, z, rad] of blobs) {
    const g = new THREE.IcosahedronGeometry(rad, 1);
    g.translate(x, y, z);
    parts.push(paint(g, 0.12, 0.28, 0.1));
  }
  const rng = mulberry32(5);
  for (let i = 0; i < 11; i++) {
    const a = rng() * 6.283,
      el = 0.2 + rng() * 0.9;
    const g = new THREE.IcosahedronGeometry(0.075, 0);
    g.translate(
      Math.cos(a) * Math.cos(el) * 0.6,
      0.4 + Math.sin(el) * 0.4,
      Math.sin(a) * Math.cos(el) * 0.6
    );
    parts.push(paint(g, 0.85, 0.06, 0.1));
  }
  return mergeGeometries(parts)!;
}

const mkInst = (g: THREE.BufferGeometry, m: THREE.Material, cap: number) => {
  const im = new THREE.InstancedMesh(g, m, cap);
  im.count = 0;
  im.frustumCulled = false;
  im.castShadow = im.receiveShadow = true;
  scene.add(im);
  return im;
};
const treeWood: THREE.InstancedMesh[] = [],
  treeLeaf: THREE.InstancedMesh[] = [],
  rockMesh: THREE.InstancedMesh[] = [];
for (let v = 0; v < 4; v++) {
  const t = GeometryBuilder.createTwistedTree(v + 3, 8 + v * 1.2, "low");
  treeWood.push(mkInst(t.wood, MaterialFactory.get("bark"), 130));
  treeLeaf.push(mkInst(t.leaves, MaterialFactory.get("leaf"), 130));
}
for (let v = 0; v < 3; v++)
  rockMesh.push(
    mkInst(
      GeometryBuilder.createRock(v + 11, 4),
      MaterialFactory.get("stone"),
      80
    )
  );
const oreMesh = mkInst(
  GeometryBuilder.createRock(21, 4),
  MaterialFactory.get("rustedIron"),
  40
);
const bushMesh = mkInst(createBush(), MaterialFactory.get("leaf"), 80);
const archMesh = mkInst(
  GeometryBuilder.createRuinArch(5),
  MaterialFactory.get("stone"),
  16
);
const campStoneMesh = mkInst(
  createCampStone(),
  MaterialFactory.get("stone"),
  16
);
const campTentMesh = mkInst(
  createCampTent(),
  new THREE.MeshStandardMaterial({ color: 0x7a6a48, roughness: 0.95 }),
  16
);
const campFireMesh = mkInst(
  createCampFire(),
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(1, 0.45, 0.1).multiplyScalar(5),
  }),
  16
);
campFireMesh.castShadow = false;
const shrineStoneMesh = mkInst(
  createShrineStone(),
  MaterialFactory.get("stone"),
  8
);
const shrineCrystalMesh = mkInst(
  createShrineCrystal(),
  MaterialFactory.get("crystal"),
  8
);
const chestMat = (
  MaterialFactory.get("wood") as THREE.MeshStandardMaterial
).clone();
chestMat.vertexColors = true;
const chestClosedMesh = mkInst(createChest(false), chestMat, 40);
const chestOpenMesh = mkInst(createChest(true), chestMat, 40);

const tM = new THREE.Matrix4(),
  tQ = new THREE.Quaternion(),
  tE = new THREE.Euler(),
  tP = new THREE.Vector3(),
  tS = new THREE.Vector3();
const tC = new THREE.Color();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
function setInst(
  im: THREE.InstancedMesh,
  i: number,
  o: { x: number; z: number; s: number; yaw: number },
  tilt: number,
  sink: number
): void {
  tE.set(Math.sin(o.yaw * 7.3) * tilt, o.yaw, Math.cos(o.yaw * 5.1) * tilt);
  tQ.setFromEuler(tE);
  tP.set(o.x, height(o.x, o.z) - sink * o.s, o.z);
  tS.setScalar(o.s);
  tM.compose(tP, tQ, tS);
  im.setMatrixAt(i, tM);
}

const loadedChests: Chest[] = [];
let curCX = NaN,
  curCZ = NaN;
function refreshWorld(px: number, pz: number): void {
  const ccx = Math.floor(px / CELL),
    ccz = Math.floor(pz / CELL);
  if (ccx === curCX && ccz === curCZ) return;
  curCX = ccx;
  curCZ = ccz;
  const tn = [0, 0, 0, 0],
    rn = [0, 0, 0];
  let on = 0,
    bn = 0,
    an = 0,
    cn = 0,
    sn = 0,
    cls = 0,
    opn = 0;
  const circles: Circle[] = [];
  loadedChests.length = 0;
  for (let cz = ccz - RANGE; cz <= ccz + RANGE; cz++) {
    for (let cx = ccx - RANGE; cx <= ccx + RANGE; cx++) {
      const c = getCell(cx, cz);
      for (const o of c.trees) {
        if (o.dead || tn[o.v] >= 130) continue;
        setInst(treeWood[o.v], tn[o.v], o, 0.06, 0.1);
        setInst(treeLeaf[o.v], tn[o.v], o, 0.06, 0.1);
        tC.setRGB(o.t[0], o.t[1], o.t[2]);
        treeLeaf[o.v].setColorAt(tn[o.v], tC);
        tn[o.v]++;
        circles.push({ x: o.x, z: o.z, r: HIT_R.tree * o.s });
      }
      for (const o of c.rocks) {
        if (o.dead || rn[o.v] >= 80) continue;
        setInst(rockMesh[o.v], rn[o.v]++, o, 0.15, 0.1);
        circles.push({ x: o.x, z: o.z, r: HIT_R.rock * o.s });
      }
      for (const o of c.ores) {
        if (o.dead || on >= 40) continue;
        setInst(oreMesh, on++, o, 0.15, 0.1);
        circles.push({ x: o.x, z: o.z, r: HIT_R.ore * o.s });
      }
      for (const o of c.bushes) {
        if (o.dead || bn >= 80) continue;
        setInst(bushMesh, bn++, o, 0, 0.05);
        circles.push({ x: o.x, z: o.z, r: HIT_R.bush * o.s });
      }
      for (const st of c.structs) {
        if (st.kind === "ruin" && an < 16) {
          setInst(archMesh, an++, st, 0, 0.1);
          for (const sgn of [-1, 1]) {
            const p = lw(st, sgn * 2.1 * st.s, 0);
            circles.push({ x: p.x, z: p.z, r: 0.55 * st.s });
          }
        } else if (st.kind === "camp" && cn < 16) {
          setInst(campStoneMesh, cn, st, 0, 0.05);
          setInst(campTentMesh, cn, st, 0, 0.05);
          setInst(campFireMesh, cn, st, 0, 0.05);
          cn++;
          circles.push({ x: st.x, z: st.z, r: 0.9 });
          const t = lw(st, -2.4, 0);
          circles.push({ x: t.x, z: t.z, r: 1.3 });
        } else if (st.kind === "shrine" && sn < 8) {
          setInst(shrineStoneMesh, sn, st, 0, 0.05);
          setInst(shrineCrystalMesh, sn, st, 0, 0.05);
          sn++;
          circles.push({ x: st.x, z: st.z, r: 1.8 });
        }
        const ch = st.chest;
        loadedChests.push(ch);
        const im = ch.opened ? chestOpenMesh : chestClosedMesh;
        const idx = ch.opened ? opn++ : cls++;
        if (idx < 40) {
          tP.set(ch.x, height(ch.x, ch.z) + ch.yoff, ch.z);
          tQ.setFromAxisAngle(Y_AXIS, ch.yaw);
          tS.setScalar(1);
          tM.compose(tP, tQ, tS);
          im.setMatrixAt(idx, tM);
        }
        circles.push({ x: ch.x, z: ch.z, r: 0.55 });
      }
    }
  }
  for (let v = 0; v < 4; v++) {
    for (const im of [treeWood[v], treeLeaf[v]]) {
      im.count = tn[v];
      im.instanceMatrix.needsUpdate = true;
    }
    if (treeLeaf[v].instanceColor)
      treeLeaf[v].instanceColor!.needsUpdate = true;
  }
  for (let v = 0; v < 3; v++) {
    rockMesh[v].count = rn[v];
    rockMesh[v].instanceMatrix.needsUpdate = true;
  }
  const counts: [THREE.InstancedMesh, number][] = [
    [oreMesh, on],
    [bushMesh, bn],
    [archMesh, an],
    [campStoneMesh, cn],
    [campTentMesh, cn],
    [campFireMesh, cn],
    [shrineStoneMesh, sn],
    [shrineCrystalMesh, sn],
    [chestClosedMesh, Math.min(cls, 40)],
    [chestOpenMesh, Math.min(opn, 40)],
  ];
  for (const [im, n] of counts) {
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }
  collision.setDynamic(circles);
}

interface NodeHit {
  o: Obj;
  kind: NodeKind;
  edge: number;
}
function findNode(
  px: number,
  pz: number,
  kinds: NodeKind[],
  range: number,
  maxEdge: number
): NodeHit | null {
  const ccx = Math.floor(px / CELL),
    ccz = Math.floor(pz / CELL);
  let best: NodeHit | null = null;
  for (let cz = ccz - range; cz <= ccz + range; cz++) {
    for (let cx = ccx - range; cx <= ccx + range; cx++) {
      const c = getCell(cx, cz);
      for (const kind of kinds) {
        const list =
          kind === "tree"
            ? c.trees
            : kind === "rock"
            ? c.rocks
            : kind === "ore"
            ? c.ores
            : c.bushes;
        for (const o of list) {
          if (o.dead) continue;
          const edge = Math.hypot(o.x - px, o.z - pz) - HIT_R[kind] * o.s;
          if (edge < maxEdge && (!best || edge < best.edge))
            best = { o, kind, edge };
        }
      }
    }
  }
  return best;
}
const NEAR_KINDS: NodeKind[] = ["tree", "rock", "ore", "bush"];

function findChest(px: number, pz: number): Chest | null {
  let best: Chest | null = null,
    bd = 2.4;
  for (const ch of loadedChests) {
    if (ch.loot && ch.loot.length === 0) continue;
    const d = Math.hypot(ch.x - px, ch.z - pz);
    if (d < bd) {
      bd = d;
      best = ch;
    }
  }
  return best;
}

function structsIn(
  x0: number,
  x1: number,
  z0: number,
  z1: number
): { x: number; z: number; kind: string }[] {
  const out: { x: number; z: number; kind: string }[] = [];
  const c0 = Math.floor(x0 / CELL),
    c1 = Math.floor(x1 / CELL),
    r0 = Math.floor(z0 / CELL),
    r1 = Math.floor(z1 / CELL);
  if (c1 - c0 > 50 || r1 - r0 > 50) return out;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      for (const st of getCell(c, r).structs)
        out.push({ x: st.x, z: st.z, kind: st.kind });
  return out;
}

// ───────────────────────── Elementos fixos ─────────────────────────
const cx0 = 6,
  cz0 = -4;
const crystals = new THREE.Mesh(
  GeometryBuilder.createCrystalCluster(3),
  MaterialFactory.get("crystal")
);
crystals.position.set(cx0, height(cx0, cz0), cz0);
crystals.scale.setScalar(1.4);
crystals.castShadow = true;
scene.add(crystals);
const crystalLight = new THREE.PointLight(0x8a4dff, 18, 14, 2);
crystalLight.position.set(cx0, height(cx0, cz0) + 1.3, cz0);
scene.add(crystalLight);
collision.addCircle({ x: cx0, z: cz0, r: 0.9 });

const pedestal = new THREE.Mesh(
  new RoundedBoxGeometry(5, 0.5, 2, 4, 0.08),
  MaterialFactory.get("stone")
);
pedestal.position.y = 0.25;
pedestal.castShadow = pedestal.receiveShadow = true;
scene.add(pedestal);
collision.addBox({ minX: -2.5, maxX: 2.5, minZ: -1, maxZ: 1 });

const torchPost = new THREE.Mesh(
  new THREE.CylinderGeometry(0.05, 0.07, 2.6, 8),
  MaterialFactory.get("wood")
);
torchPost.position.set(0, 1.3, 1.9);
torchPost.castShadow = true;
scene.add(torchPost);
collision.addCircle({ x: 0, z: 1.9, r: 0.15 });
const flame = new THREE.Mesh(
  new THREE.ConeGeometry(0.11, 0.38, 7),
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(1, 0.45, 0.1).multiplyScalar(6),
  })
);
flame.position.set(0, 2.8, 1.9);
scene.add(flame);
lighting.addTorch(new TorchLight(new THREE.Vector3(0, 2.8, 1.9)));

// ───────────────────────── Jogador, criaturas, mapa ─────────────────────────
const player = new PlayerController(
  camera,
  gr.renderer.domElement,
  height,
  collision
);
scene.add(player.rig.root);
const mobs = new MobManager(scene, height, collision);
mobs.pick = (x, z) => {
  const w = BIOMES[biomeOf(x, z)].mobs;
  let r = Math.random();
  for (const [k, p] of w) {
    r -= p;
    if (r <= 0) return k;
  }
  return w[0][0];
};

const $ = (id: string) => document.getElementById(id)!;
const menu = $("menu"),
  ui = $("ui");
const invPanel = $("invPanel"),
  mapPanel = $("mapPanel"),
  buildPanel = $("buildPanel"),
  chestPanel = $("chestPanel");
const promptEl = $("prompt"),
  toastEl = $("toast"),
  compass = $("compass"),
  arrow = $("arrow"),
  distEl = $("dist");
const fpsEl = $("fps"),
  hurtEl = $("hurt"),
  hotbarEl = $("hotbar"),
  miniMap = $("miniMap") as HTMLCanvasElement,
  biomeEl = $("biomeName");
const secInv = $("secInv"),
  secCraft = $("secCraft"),
  tabBtnInv = $("tabBtnInv"),
  tabBtnCraft = $("tabBtnCraft");
const invGrid = $("invGrid"),
  eqList = $("eqList"),
  invStats = $("invStats"),
  craftList = $("craftList");
const buildList = $("buildList"),
  chestList = $("chestList");
const startBtn = $("startBtn") as HTMLButtonElement;
const hpBar = document.querySelector("#hp i") as HTMLElement;
const stBar = document.querySelector("#st i") as HTMLElement;

const map = new MapSystem({
  canvas: $("mapCanvas") as HTMLCanvasElement,
  listEl: $("mapList"),
  typeSel: $("mapType") as HTMLSelectElement,
  centerBtn: $("mapCenter"),
  height,
  biomeColor: (x, z) => BIOMES[biomeOf(x, z)].map,
  structures: structsIn,
  player: () => ({
    x: player.position.x,
    z: player.position.z,
    yaw: player.cameraYaw,
  }),
  onMarker: () => {
    player.counters.markers++;
  },
});

type Panel = null | "inv" | "craft" | "map" | "build" | "chest";
let panel: Panel = null;
let tutorial: Tutorial | null = null;
let started = false;
let suppressUnlock = false;
let toastTimer = 0;
let hurtOp = 0;
let selSlot: number | null = null;
let fightTimer = 0;
let activeChest: Chest | null = null;

function toast(html: string, secs = 2): void {
  toastEl.innerHTML = html;
  toastEl.style.opacity = "1";
  toastTimer = secs;
}

// ───────────────────────── Inventário (UI) ─────────────────────────
function durBar(s: Stack): string {
  const def = ITEMS[s.id];
  if (!def.dur || s.dur === undefined) return "";
  const p = Math.max(0, Math.min(1, s.dur / def.dur));
  return `<i class="dur" style="width:${p * 46}px;background:hsl(${Math.round(
    p * 110
  )},75%,45%)"></i>`;
}
function itemTitle(s: Stack): string {
  const def = ITEMS[s.id];
  return (
    `${def.name} — ${def.desc}` +
    (def.dur && s.dur !== undefined
      ? ` (Durabilidade ${s.dur}/${def.dur})`
      : "")
  );
}
function fillSlot(el: HTMLElement, s: Stack | null, key: number | null): void {
  const k = key !== null ? `<span class="k">${key}</span>` : "";
  if (!s) {
    el.style.removeProperty("--c");
    el.innerHTML = k;
    el.title = "";
    return;
  }
  const def = ITEMS[s.id];
  el.style.setProperty("--c", def.color);
  el.innerHTML =
    `${k}<span class="ic" style="filter:${def.fx}">${def.icon}</span>` +
    (s.count > 1 ? `<span class="ct">${s.count}</span>` : "") +
    durBar(s);
  el.title = itemTitle(s);
}

const hotSlots: HTMLElement[] = [];
for (let i = 0; i < HOTBAR; i++) {
  const el = document.createElement("div");
  el.className = "slot";
  hotbarEl.appendChild(el);
  hotSlots.push(el);
}
const gridCells: HTMLElement[] = [];
for (let i = 0; i < TOTAL; i++) {
  const el = document.createElement("div");
  el.className = "cell";
  el.dataset.i = String(i);
  invGrid.appendChild(el);
  gridCells.push(el);
}
function renderHotbar(): void {
  hotSlots.forEach((el, i) => {
    fillSlot(el, player.inv.slots[i], i + 1);
    el.classList.toggle("sel", i === player.inv.selected);
  });
}
function renderGrid(): void {
  gridCells.forEach((el, i) => {
    fillSlot(el, player.inv.slots[i], i < HOTBAR ? i + 1 : null);
    el.classList.toggle("pick", selSlot === i);
  });
}
function renderEquip(): void {
  eqList.innerHTML = EQUIP_SLOTS.map((slot) => {
    const e = player.equipment[slot];
    if (!e)
      return `<div class="eq empty"><b>${SLOT_NAMES[slot]}</b><span>—</span></div>`;
    const def = ITEMS[e.id];
    const pct = Math.round((e.dur / (def.dur ?? 1)) * 100);
    return (
      `<div class="eq" data-eq="${slot}" title="Clique para desequipar"><b>${SLOT_NAMES[slot]}</b>` +
      `<span style="filter:${def.fx}">${def.icon}</span><span>${def.name} <small>${pct}%</small></span></div>`
    );
  }).join("");
  invStats.innerHTML = `Vida ${Math.ceil(player.health)}/${
    player.maxHealth
  }<br>Defesa ${player.defense}%`;
}
function costHtml(cost: Partial<Record<ItemId, number>>): string {
  return (Object.entries(cost) as [ItemId, number][])
    .map(
      ([k, n]) =>
        `<span class="${player.inv.count(k) >= n ? "ok" : "lack"}">${n} ${
          ITEMS[k].name
        }</span>`
    )
    .join(" · ");
}
function renderCraft(): void {
  let last = "";
  craftList.innerHTML = RECIPES.map((r, i) => {
    const def = ITEMS[r.id];
    const have = def.slot
      ? player.equipment[def.slot] !== null &&
        player.equipment[def.slot]!.id === r.id
      : !!def.dur && player.owns(r.id);
    const ok = player.canAfford(r);
    const head = r.cat !== last ? `<div class="cat">${r.cat}</div>` : "";
    last = r.cat;
    return (
      `${head}<div class="rc${
        have ? " done" : ""
      }"><span class="ic" style="filter:${def.fx}">${
        def.icon
      }</span><div class="info">${def.name}` +
      `${r.count && r.count > 1 ? ` x${r.count}` : ""}${
        have ? " ✓" : ""
      }<div class="rd">${def.desc}</div><div class="rcost">${costHtml(
        r.cost
      )}</div></div>` +
      `<button data-r="${i}"${
        have || !ok ? " disabled" : ""
      }>Criar</button></div>`
    );
  }).join("");
}
function renderBuild(): void {
  buildList.innerHTML = BUILD.map((b, i) => {
    const ok = player.canAfford(b);
    return (
      `<div class="rc"><span class="ic">${b.icon}</span><div class="info">${b.name}<div class="rd">${b.desc}</div>` +
      `<div class="rcost">${costHtml(b.cost)}</div></div><button data-b="${i}"${
        ok ? "" : " disabled"
      }>Escolher</button></div>`
    );
  }).join("");
}
function renderChest(): void {
  const loot = activeChest?.loot ?? [];
  chestList.innerHTML =
    loot.length === 0
      ? '<div style="text-align:center;opacity:.6">Vazio</div>'
      : loot
          .map((l, i) => {
            const def = ITEMS[l.id];
            const pct =
              def.dur && l.dur !== undefined
                ? ` <small>(${Math.round((l.dur / def.dur) * 100)}%)</small>`
                : "";
            return (
              `<div class="ce${
                l.rare ? " rare" : ""
              }" data-ci="${i}"><span class="ic" style="filter:${def.fx}">${
                def.icon
              }</span>` +
              `<span>${l.count > 1 ? l.count + " " : ""}${def.name}${pct}${
                l.rare ? " ✦" : ""
              }</span></div>`
            );
          })
          .join("");
}
function renderPanel(): void {
  if (panel === "inv") {
    renderGrid();
    renderEquip();
  } else if (panel === "craft") renderCraft();
  else if (panel === "build") renderBuild();
  else if (panel === "chest") renderChest();
}
player.inv.subscribe(() => {
  renderHotbar();
  renderPanel();
});
player.onEquipChange = () => {
  if (panel === "inv") renderEquip();
};
renderHotbar();

function setTab(p: "inv" | "craft"): void {
  secInv.style.display = p === "inv" ? "flex" : "none";
  secCraft.style.display = p === "craft" ? "block" : "none";
  tabBtnInv.classList.toggle("on", p === "inv");
  tabBtnCraft.classList.toggle("on", p === "craft");
}

invGrid.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-i]"
  ) as HTMLElement | null;
  if (!el) return;
  const i = Number(el.dataset.i);
  if (selSlot === null) {
    if (player.inv.slots[i]) {
      selSlot = i;
      renderGrid();
    }
    return;
  }
  const from = selSlot;
  selSlot = null;
  if (from !== i) player.inv.swap(from, i);
  else renderGrid();
});
invGrid.addEventListener("dblclick", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-i]"
  ) as HTMLElement | null;
  if (!el) return;
  selSlot = null;
  const i = Number(el.dataset.i);
  const msg = player.equipFromSlot(i) ?? player.useSlot(i);
  if (msg) toast(msg);
});
eqList.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-eq]"
  ) as HTMLElement | null;
  if (!el) return;
  if (!player.unequip(el.dataset.eq as EquipSlot)) toast("Inventário cheio");
  renderEquip();
});
craftList.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-r]"
  ) as HTMLElement | null;
  if (!el) return;
  const r = RECIPES[Number(el.dataset.r)];
  const res = player.craft(r);
  toast(
    res.ok ? `Criado: ${ITEMS[r.id].name}` : res.reason ?? "Não foi possível"
  );
  renderCraft();
});
buildList.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-b]"
  ) as HTMLElement | null;
  if (!el) return;
  startBuild(BUILD[Number(el.dataset.b)]);
});
chestList.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest(
    "[data-ci]"
  ) as HTMLElement | null;
  if (el) takeLoot(Number(el.dataset.ci));
});
$("chestAll").addEventListener("click", () => {
  while (activeChest?.loot && activeChest.loot.length > 0 && takeLoot(0)) {
    /* pega tudo */
  }
});
$("chestClose").addEventListener("click", () => closePanel());
tabBtnInv.addEventListener("click", () => {
  if (panel === "inv" || panel === "craft") {
    panel = "inv";
    setTab("inv");
    renderPanel();
  }
});
tabBtnCraft.addEventListener("click", () => {
  if (panel === "inv" || panel === "craft") {
    panel = "craft";
    setTab("craft");
    renderPanel();
  }
});

function takeLoot(i: number): boolean {
  const ch = activeChest;
  if (!ch?.loot || !ch.loot[i]) return false;
  const l = ch.loot[i];
  const left = player.inv.add(l.id, l.count, l.dur);
  if (left === l.count) {
    toast("Inventário cheio");
    return false;
  }
  if (left > 0) {
    l.count = left;
    toast("Inventário cheio");
    renderChest();
    return false;
  }
  ch.loot.splice(i, 1);
  if (ch.loot.length === 0) curCX = NaN;
  renderChest();
  return true;
}

// ───────────────────────── Painéis e pointer lock ─────────────────────────
function pauseMenu(): void {
  player.enabled = false;
  player.clearInput();
  menu.style.display = "flex";
  ui.style.display = "none";
  startBtn.textContent = "Continuar";
}
function relock(): void {
  try {
    const p = gr.renderer.domElement.requestPointerLock() as unknown as
      | Promise<void>
      | undefined;
    if (p && typeof p.catch === "function") p.catch(() => pauseMenu());
  } catch {
    pauseMenu();
  }
}
function showPanel(p: Exclude<Panel, null>): void {
  panel = p;
  invPanel.style.display = p === "inv" || p === "craft" ? "flex" : "none";
  mapPanel.style.display = p === "map" ? "flex" : "none";
  buildPanel.style.display = p === "build" ? "block" : "none";
  chestPanel.style.display = p === "chest" ? "block" : "none";
  if (p === "map") map.open();
  else if (p === "inv" || p === "craft") setTab(p);
  renderPanel();
}
function openPanel(p: Exclude<Panel, null>): void {
  if (!started) return;
  if (panel === null) {
    if (!player.enabled) return;
    player.enabled = false;
    player.clearInput();
    if (document.pointerLockElement) {
      suppressUnlock = true;
      document.exitPointerLock();
    }
  } else if (panel === "map") map.close();
  if (p === "inv") player.counters.invOpens++;
  if (p === "craft") player.counters.craftOpens++;
  if (p === "map") player.counters.mapOpens++;
  selSlot = null;
  showPanel(p);
}
function closePanel(): void {
  if (panel === null) return;
  if (panel === "map") map.close();
  panel = null;
  activeChest = null;
  for (const el of [invPanel, mapPanel, buildPanel, chestPanel])
    el.style.display = "none";
  player.enabled = true;
  relock();
}
function togglePanel(p: Exclude<Panel, null>): void {
  if (panel === p) closePanel();
  else openPanel(p);
}

startBtn.addEventListener("click", () => {
  started = true;
  menu.style.display = "none";
  ui.style.display = "block";
  player.enabled = true;
  panel = null;
  if (!tutorial) tutorial = new Tutorial(player);
  relock();
});
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === gr.renderer.domElement) return;
  if (suppressUnlock) {
    suppressUnlock = false;
    return;
  }
  if (started && panel === null) pauseMenu();
});
document.addEventListener("pointerlockerror", () => {
  if (started && panel === null) pauseMenu();
});

// ───────────────────────── Construção (martelo) ─────────────────────────
const woodMat = MaterialFactory.get("wood");
const stoneMat = MaterialFactory.get("stone");
const ghostOk = new THREE.MeshBasicMaterial({
  color: 0x55ff77,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});
const ghostBad = new THREE.MeshBasicMaterial({
  color: 0xff5544,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});
interface Placed {
  id: BuildId;
  key: string;
  group: THREE.Group;
  boxes: Box[];
  circles: Circle[];
  x: number;
  z: number;
  piece: BuildPiece;
}
const placed: Placed[] = [];
let buildSel: BuildPiece | null = null;
let ghost: THREE.Group | null = null;
let ghostValid: boolean | null = null;
let ghostSnap = { x: 0, z: 0, alongX: true };

const isEdge = (id: BuildId) =>
  id === "wood_wall" || id === "stone_wall" || id === "door";
const groupOf = (id: BuildId) =>
  isEdge(id)
    ? "edge"
    : id === "wood_floor" || id === "stone_floor"
    ? "floor"
    : id === "roof"
    ? "roof"
    : "obj";

function makePiece(
  id: BuildId,
  alongX: boolean,
  ghostMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const add = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const me = new THREE.Mesh(geo, ghostMat ?? m);
    me.position.set(x, y, z);
    me.castShadow = !ghostMat;
    me.receiveShadow = true;
    g.add(me);
    return me;
  };
  const rb = (w: number, h: number, d: number) =>
    new RoundedBoxGeometry(w, h, d, 2, 0.03);
  switch (id) {
    case "wood_floor":
      add(rb(2, 0.2, 2), woodMat, 0, 0, 0);
      break;
    case "stone_floor":
      add(rb(2, 0.2, 2), stoneMat, 0, 0, 0);
      break;
    case "wood_wall":
      add(rb(2, 4, 0.4), woodMat, 0, 1.5, 0);
      break;
    case "stone_wall":
      add(rb(2, 4, 0.4), stoneMat, 0, 1.5, 0);
      break;
    case "door":
      add(rb(0.55, 4, 0.4), woodMat, -0.725, 1.5, 0);
      add(rb(0.55, 4, 0.4), woodMat, 0.725, 1.5, 0);
      add(rb(1.2, 1.1, 0.4), woodMat, 0, 2.95, 0);
      break;
    case "roof":
      add(rb(2.3, 0.3, 2.3), woodMat, 0, 3.55, 0);
      break;
    case "tower": {
      add(new THREE.CylinderGeometry(1.5, 1.7, 8, 12), stoneMat, 0, 3.5, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(
          rb(0.55, 0.7, 0.55),
          stoneMat,
          Math.cos(a) * 1.4,
          7.85,
          Math.sin(a) * 1.4
        );
      }
      add(
        new THREE.BoxGeometry(0.7, 1.5, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x050505 }),
        0,
        0.75,
        1.62
      );
      break;
    }
    case "forge": {
      add(rb(1.6, 1.2, 1.2), stoneMat, 0, 0.6, 0);
      add(rb(0.5, 1.4, 0.5), stoneMat, 0.4, 1.7, -0.3);
      add(
        new THREE.BoxGeometry(0.6, 0.3, 0.05),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1, 0.4, 0.08).multiplyScalar(4),
        }),
        0,
        0.55,
        0.62
      );
      break;
    }
    case "campfire": {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(
          rb(0.25, 0.22, 0.25),
          stoneMat,
          Math.cos(a) * 0.55,
          0.1,
          Math.sin(a) * 0.55
        );
      }
      for (let i = 0; i < 3; i++) {
        const log = add(
          new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6),
          woodMat,
          0,
          0.2,
          0
        );
        log.rotation.set(Math.PI / 2, 0, (i / 3) * Math.PI);
      }
      add(
        new THREE.ConeGeometry(0.22, 0.6, 6),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1, 0.45, 0.1).multiplyScalar(5),
        }),
        0,
        0.5,
        0
      );
      if (!ghostMat) {
        const l = new THREE.PointLight(0xff8030, 10, 11, 2);
        l.position.y = 1;
        g.add(l);
      }
      break;
    }
  }
  if (isEdge(id) && !alongX) g.rotation.y = Math.PI / 2;
  return g;
}

function collisionFor(
  id: BuildId,
  x: number,
  z: number,
  alongX: boolean
): { boxes: Box[]; circles: Circle[] } {
  const boxes: Box[] = [],
    circles: Circle[] = [];
  const seg = (a: number, b: number) =>
    alongX
      ? { minX: x + a, maxX: x + b, minZ: z - 0.2, maxZ: z + 0.2 }
      : { minX: x - 0.2, maxX: x + 0.2, minZ: z + a, maxZ: z + b };
  if (id === "wood_wall" || id === "stone_wall") boxes.push(seg(-1, 1));
  else if (id === "door") {
    boxes.push(seg(-1, -0.45));
    boxes.push(seg(0.45, 1));
  } else if (id === "forge")
    boxes.push({ minX: x - 0.8, maxX: x + 0.8, minZ: z - 0.6, maxZ: z + 0.6 });
  else if (id === "tower") circles.push({ x, z, r: 1.6 });
  else if (id === "campfire") circles.push({ x, z, r: 0.5 });
  return { boxes, circles };
}

function snapPiece(
  id: BuildId,
  px: number,
  pz: number
): { x: number; z: number; alongX: boolean } {
  if (!isEdge(id))
    return {
      x: Math.floor(px / 2) * 2 + 1,
      z: Math.floor(pz / 2) * 2 + 1,
      alongX: true,
    };
  const a = {
    x: Math.floor(px / 2) * 2 + 1,
    z: Math.round(pz / 2) * 2,
    alongX: true,
  };
  const b = {
    x: Math.round(px / 2) * 2,
    z: Math.floor(pz / 2) * 2 + 1,
    alongX: false,
  };
  return Math.hypot(a.x - px, a.z - pz) <= Math.hypot(b.x - px, b.z - pz)
    ? a
    : b;
}
const groundY = (x: number, z: number) =>
  Math.max(
    height(x, z),
    height(x + 1, z + 1),
    height(x - 1, z - 1),
    height(x + 1, z - 1),
    height(x - 1, z + 1)
  );
const pieceKey = (id: BuildId, s: { x: number; z: number; alongX: boolean }) =>
  `${groupOf(id)}:${s.x},${s.z},${isEdge(id) ? s.alongX : ""}`;

function buildTarget(): { x: number; z: number } {
  const f = player.facingDir;
  return { x: player.position.x + f.x * 3.5, z: player.position.z + f.z * 3.5 };
}
function canPlace(
  piece: BuildPiece,
  s: { x: number; z: number; alongX: boolean }
): string | null {
  if (!player.canAfford(piece)) return "Faltam recursos";
  const key = pieceKey(piece.id, s);
  if (placed.some((p) => p.key === key)) return "Já existe uma peça aqui";
  const solid =
    piece.id !== "wood_floor" &&
    piece.id !== "stone_floor" &&
    piece.id !== "roof";
  if (
    solid &&
    Math.hypot(player.position.x - s.x, player.position.z - s.z) < 1.3
  )
    return "Muito perto de você";
  return null;
}

function startBuild(piece: BuildPiece): void {
  cancelBuild();
  buildSel = piece;
  player.suppressPrimary = true;
  ghost = makePiece(piece.id, true, ghostOk);
  scene.add(ghost);
  ghostValid = null;
  closePanel();
}
function cancelBuild(): void {
  buildSel = null;
  player.suppressPrimary = false;
  if (ghost) {
    scene.remove(ghost);
    ghost = null;
  }
}
function updateGhost(): void {
  if (!buildSel || !ghost) return;
  if (player.heldId !== "hammer") {
    cancelBuild();
    return;
  }
  const t = buildTarget();
  ghostSnap = snapPiece(buildSel.id, t.x, t.z);
  ghost.position.set(
    ghostSnap.x,
    groundY(ghostSnap.x, ghostSnap.z),
    ghostSnap.z
  );
  ghost.rotation.y = isEdge(buildSel.id) && !ghostSnap.alongX ? Math.PI / 2 : 0;
  const ok = canPlace(buildSel, ghostSnap) === null;
  if (ok !== ghostValid) {
    ghostValid = ok;
    ghost.traverse((o) => {
      if ((o as THREE.Mesh).isMesh)
        (o as THREE.Mesh).material = ok ? ghostOk : ghostBad;
    });
  }
}
function placePiece(): void {
  if (!buildSel) return;
  const why = canPlace(buildSel, ghostSnap);
  if (why) {
    toast(why);
    return;
  }
  const piece = buildSel;
  (Object.entries(piece.cost) as [ItemId, number][]).forEach(([k, n]) =>
    player.inv.remove(k, n)
  );
  const g = makePiece(piece.id, ghostSnap.alongX);
  g.position.set(ghostSnap.x, groundY(ghostSnap.x, ghostSnap.z), ghostSnap.z);
  scene.add(g);
  const col = collisionFor(
    piece.id,
    ghostSnap.x,
    ghostSnap.z,
    ghostSnap.alongX
  );
  col.boxes.forEach((b) => collision.addBox(b));
  col.circles.forEach((c) => collision.addCircle(c));
  placed.push({
    id: piece.id,
    key: pieceKey(piece.id, ghostSnap),
    group: g,
    boxes: col.boxes,
    circles: col.circles,
    x: ghostSnap.x,
    z: ghostSnap.z,
    piece,
  });
  ghostValid = null;
  player.damageHeld(1);
}
function demolish(): void {
  const t = buildTarget();
  let best: Placed | null = null,
    bd = 2.8;
  for (const p of placed) {
    const d = Math.hypot(p.x - t.x, p.z - t.z);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (!best) {
    toast("Nada para demolir aqui");
    return;
  }
  scene.remove(best.group);
  best.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
  });
  best.boxes.forEach((b) => collision.removeBox(b));
  best.circles.forEach((c) => collision.removeCircle(c));
  placed.splice(placed.indexOf(best), 1);
  (Object.entries(best.piece.cost) as [ItemId, number][]).forEach(([k, n]) =>
    player.inv.add(k, Math.floor(n / 2))
  );
  toast(`Demolido: ${best.piece.name}`);
}
window.addEventListener("mousedown", (e) => {
  if (!started || !player.enabled || panel !== null) return;
  if (buildSel) {
    if (e.button === 0) placePiece();
    else if (e.button === 2) cancelBuild();
    return;
  }
  if (e.button === 2 && player.heldId === "hammer") demolish();
});

// ───────────────────────── Coleta, baús, combate ─────────────────────────
function applyGather(n: NodeHit): void {
  const { o, kind } = n;
  if (o.dead) return;
  const held = player.heldDef;
  const tier = (tool: string) =>
    held && held.tool === tool ? held.tier ?? 0 : 0;
  let msg = "",
    full = 0,
    usedTool = false;
  const give = (id: ItemId, k: number) => {
    if (k > 0) full += player.inv.add(id, k);
  };
  if (kind === "tree") {
    const t = tier("axe");
    const wood = [1, 3, 5][t],
      fiber = (o.hp % 2 === 1 ? 1 : 0) + (t > 0 ? 1 : 0);
    give("wood", wood);
    give("fiber", fiber);
    msg = `+${wood} Madeira` + (fiber ? ` +${fiber} Fibra` : "");
    if (t > 0) {
      player.counters.axeGathers++;
      usedTool = true;
    }
  } else if (kind === "rock") {
    const t = tier("pickaxe");
    const st = [1, 3, 4][t];
    give("stone", st);
    msg = `+${st} Pedra`;
    if (t > 0) {
      player.counters.pickGathers++;
      usedTool = true;
    }
  } else if (kind === "ore") {
    const t = tier("pickaxe");
    if (t < 1) {
      toast("Precisa de uma picareta");
      return;
    }
    const iron = [0, 3, 5][t];
    give("iron", iron);
    msg = `+${iron} Minério de Ferro`;
    player.counters.pickGathers++;
    usedTool = true;
  } else {
    const b = 1 + Math.floor(Math.random() * 3);
    give("berry", b);
    msg = `+${b} Frutinha`;
  }
  if (usedTool) player.damageHeld(1);
  o.hp--;
  if (o.hp <= 0) {
    o.dead = true;
    curCX = NaN;
    msg += " (esgotado)";
  }
  if (full > 0) msg += " — inventário cheio!";
  player.counters.gathers++;
  toast(msg);
}

player.primaryMode = () => {
  const held = player.heldDef;
  if (held && (held.tool === "sword" || held.tool === "spear")) return "attack";
  const m = mobs.nearestAlive(player.position);
  if (m && Math.hypot(m.x - player.position.x, m.z - player.position.z) < 3.4)
    return "attack";
  return findNode(player.position.x, player.position.z, NEAR_KINDS, 1, 2.2)
    ? "gather"
    : "attack";
};
player.onGatherImpact = () => {
  const n = findNode(player.position.x, player.position.z, NEAR_KINDS, 1, 2.4);
  if (n) applyGather(n);
};

function openChest(ch: Chest): void {
  if (!ch.loot) ch.loot = rollLoot(ch.kind, ch.seed);
  if (!ch.opened) {
    ch.opened = true;
    curCX = NaN;
  }
  activeChest = ch;
  openPanel("chest");
}

player.onAttackImpact = (damage, range) => {
  const killed = mobs.hit(player.position, player.facingDir, range, damage);
  for (const m of killed) {
    player.counters.kills++;
    const lines = m.drops().map((d) => {
      const left = player.inv.add(d.id, d.count);
      return `${ITEMS[d.id].icon} ${d.count - left} ${ITEMS[d.id].name}`;
    });
    toast(`${m.def.name} derrotado<br>${lines.join("<br>")}`, 3);
  }
};
player.onHurt = (r) => {
  if (r === "hit") hurtOp = 0.7;
  else if (r === "blocked") hurtOp = 0.25;
};
player.onBreak = (name) => toast(`${name} quebrou!`, 3);
player.onDeath = () => {
  mobs.clear();
  player.respawn();
  hurtOp = 1;
  toast("Você caiu...<br>e acordou perto da tocha.", 4);
};

window.addEventListener("keydown", (e) => {
  if (!started || e.repeat) return;
  if (e.code === "Escape" && panel !== null) {
    closePanel();
    return;
  }
  if (e.code === "KeyI") {
    togglePanel("inv");
    return;
  }
  if (e.code === "KeyC") {
    togglePanel(player.heldId === "hammer" ? "build" : "craft");
    return;
  }
  if (e.code === "KeyM") {
    togglePanel("map");
    return;
  }
  if (e.code === "KeyE" && panel === "chest") {
    closePanel();
    return;
  }
  if (!player.enabled) return;
  if (e.code === "KeyT") tutorial?.skip();
  if (e.code === "KeyF") {
    const msg = player.useSelected();
    if (msg) toast(msg);
  }
  if (e.code === "KeyE") {
    const ch = findChest(player.position.x, player.position.z);
    if (ch) openChest(ch);
  }
});

// ───────────────────────── Seta do tutorial ─────────────────────────
const fwdV = new THREE.Vector3();
function updateCompass(): void {
  const kind = tutorial?.activeTarget ?? null;
  let tgt: { x: number; z: number } | null = null;
  if (kind === "mob") tgt = mobs.nearestAlive(player.position);
  else if (kind) {
    const n = findNode(
      player.position.x,
      player.position.z,
      [kind],
      RANGE,
      Infinity
    );
    if (n) tgt = n.o;
  }
  if (!tgt) {
    compass.style.display = "none";
    return;
  }
  compass.style.display = "block";
  camera.getWorldDirection(fwdV);
  const fx = fwdV.x,
    fz = fwdV.z,
    fl = Math.hypot(fx, fz) || 1;
  const dx = tgt.x - player.position.x,
    dz = tgt.z - player.position.z;
  const ahead = (dx * fx + dz * fz) / fl;
  const right = (dx * -fz + dz * fx) / fl;
  arrow.style.transform = `rotate(${Math.atan2(right, ahead)}rad)`;
  distEl.textContent = `${Math.round(Math.hypot(dx, dz))} m`;
}

const PROMPT_TEXT: Record<NodeKind, string> = {
  tree: "Coletar madeira",
  rock: "Coletar pedra",
  ore: "Minerar ferro",
  bush: "Colher frutinhas",
};

// ───────────────────────── Loop ─────────────────────────
const clock = new THREE.Clock();
let fpsAcc = 0,
  fpsFrames = 0,
  miniT = 0,
  biomeT = 0;
let curBiome: BiomeId | null = null;
const loop = () => {
  const dt = Math.min(clock.getDelta(), 0.1),
    t = clock.elapsedTime;
  fpsAcc += dt;
  fpsFrames++;
  if (fpsAcc >= 0.5) {
    fpsEl.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
    fpsAcc = 0;
    fpsFrames = 0;
  }

  flame.scale.set(1 + Math.sin(t * 19) * 0.12, 1 + Math.sin(t * 13) * 0.2, 1);
  crystalLight.intensity = 16 + Math.sin(t * 2.3) * 4;

  updateTerrain(player.position.x, player.position.z);
  refreshWorld(player.position.x, player.position.z);

  if (!started) {
    camera.position.set(
      Math.sin(t * 0.12) * 12,
      3.5,
      7 + Math.cos(t * 0.12) * 5
    );
    camera.lookAt(0, 1.6, 2);
  }
  player.update(dt);
  if (player.enabled) mobs.update(dt, player, camera, 2);
  tutorial?.update(dt);
  updateGhost();

  if (
    player.enabled &&
    tutorial &&
    tutorial.stepId === "fight" &&
    mobs.aliveCount() === 0
  ) {
    fightTimer -= dt;
    if (fightTimer <= 0) {
      fightTimer = 3;
      camera.getWorldDirection(fwdV);
      mobs.spawn(
        "wolf",
        player.position.x + fwdV.x * 16,
        player.position.z + fwdV.z * 16
      );
    }
  }

  if (started) {
    map.reveal(player.position.x, player.position.z);
    biomeT += dt;
    if (biomeT > 0.5) {
      biomeT = 0;
      const b = biomeOf(player.position.x, player.position.z);
      if (b !== curBiome) {
        if (curBiome !== null) toast(`Entrando em<br>${BIOMES[b].name}`, 3);
        curBiome = b;
        biomeEl.textContent = BIOMES[b].name;
      }
    }
  }
  map.tick(dt);
  miniT += dt;
  if (started && miniT > 0.15) {
    miniT = 0;
    map.drawMini(miniMap);
  }

  hpBar.style.width = `${(player.health / player.maxHealth) * 100}%`;
  stBar.style.width = `${(player.stamina / player.maxStamina) * 100}%`;
  if (panel === "inv")
    invStats.innerHTML = `Vida ${Math.ceil(player.health)}/${
      player.maxHealth
    }<br>Defesa ${player.defense}%`;
  hurtOp = Math.max(0, hurtOp - dt * 1.5);
  hurtEl.style.opacity = String(hurtOp);

  let pt = "";
  if (player.enabled) {
    if (buildSel) {
      const why = canPlace(buildSel, ghostSnap);
      pt =
        why ?? `Botão esquerdo: construir ${buildSel.name} · direito: cancelar`;
    } else {
      const ch = findChest(player.position.x, player.position.z);
      if (ch) pt = "[E] Abrir baú";
      else {
        const n = findNode(
          player.position.x,
          player.position.z,
          NEAR_KINDS,
          1,
          2.2
        );
        if (n) {
          const tool = player.heldDef?.tool;
          pt =
            n.kind === "ore" && tool !== "pickaxe"
              ? "Precisa de uma picareta"
              : `[Botão esquerdo] ${PROMPT_TEXT[n.kind]}`;
        }
      }
    }
  }
  promptEl.style.display = pt ? "block" : "none";
  promptEl.textContent = pt;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.style.opacity = "0";
  }
  if (player.enabled) updateCompass();
  else compass.style.display = "none";

  lighting.follow(player.position);
  lighting.setTimeOfDay(lighting.timeOfDay);
  lighting.update(t);
  post.render(dt);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

startBtn.disabled = false;
startBtn.textContent = "Iniciar Jogo";
