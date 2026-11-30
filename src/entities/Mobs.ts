import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Collision } from "../engine/Collision";
import type { ItemId } from "../data/ItemData";
import type { PlayerController } from "../player/PlayerController";

export type MobKind = "wolf" | "bandit" | "skeleton";
export interface Drop {
  id: ItemId;
  count: number;
}
export interface MobDef {
  name: string;
  hp: number;
  speed: number;
  damage: number;
  aggro: number;
  range: number;
  cooldown: number;
  windup: number;
  radius: number;
  height: number;
  drops: () => Drop[];
}

const rnd = (a: number, b: number) =>
  a + Math.floor(Math.random() * (b - a + 1));
const lerp = THREE.MathUtils.lerp;

export const MOB_DEFS: Record<MobKind, MobDef> = {
  wolf: {
    name: "Lobo Sombrio",
    hp: 34,
    speed: 5.2,
    damage: 9,
    aggro: 18,
    range: 1.7,
    cooldown: 1.1,
    windup: 0.3,
    radius: 0.55,
    height: 1.3,
    drops: () => [
      { id: "leather", count: rnd(1, 3) },
      { id: "meat", count: rnd(1, 2) },
    ],
  },
  bandit: {
    name: "Bandido",
    hp: 55,
    speed: 3.7,
    damage: 15,
    aggro: 15,
    range: 2.0,
    cooldown: 1.6,
    windup: 0.45,
    radius: 0.5,
    height: 1.95,
    drops: () => {
      const d: Drop[] = [{ id: "leather", count: rnd(1, 2) }];
      const f = rnd(0, 2);
      if (f > 0) d.push({ id: "fiber", count: f });
      if (Math.random() < 0.25) d.push({ id: "iron", count: rnd(1, 3) });
      if (Math.random() < 0.08) d.push({ id: "potion", count: 1 });
      return d;
    },
  },
  skeleton: {
    name: "Esqueleto Antigo",
    hp: 42,
    speed: 3.2,
    damage: 11,
    aggro: 16,
    range: 2.0,
    cooldown: 1.4,
    windup: 0.4,
    radius: 0.45,
    height: 1.9,
    drops: () => {
      const d: Drop[] = [{ id: "bone", count: rnd(1, 3) }];
      if (Math.random() < 0.3) d.push({ id: "stone", count: rnd(1, 2) });
      return d;
    },
  },
};

interface Model {
  group: THREE.Group;
  legs: THREE.Group[];
  arm?: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
}

const stdMat = (color: number, emissive = 0x000000, ei = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    metalness: 0.05,
    emissive,
    emissiveIntensity: ei,
  });
const rb = (w: number, h: number, d: number, r = 0.03) =>
  new RoundedBoxGeometry(w, h, d, 2, r);

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function limb(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  len: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  part(g, rb(w, len, w, 0.02), mat, 0, -len / 2, 0);
  parent.add(g);
  return g;
}

function buildWolf(): Model {
  const g = new THREE.Group();
  const fur = stdMat(0x2b2e35),
    dark = stdMat(0x1a1c21),
    eye = stdMat(0x000000, 0xff2a1a, 3);
  part(g, rb(0.5, 0.46, 1.0, 0.12), fur, 0, 0.68, -0.05);
  part(g, rb(0.56, 0.52, 0.46, 0.14), fur, 0, 0.7, 0.32);
  part(g, rb(0.34, 0.3, 0.4, 0.1), fur, 0, 0.86, 0.72);
  part(g, rb(0.2, 0.16, 0.3, 0.06), dark, 0, 0.78, 0.98);
  part(g, new THREE.ConeGeometry(0.06, 0.18, 4), dark, -0.1, 1.07, 0.66);
  part(g, new THREE.ConeGeometry(0.06, 0.18, 4), dark, 0.1, 1.07, 0.66);
  part(g, new THREE.BoxGeometry(0.06, 0.03, 0.02), eye, -0.1, 0.9, 0.92);
  part(g, new THREE.BoxGeometry(0.06, 0.03, 0.02), eye, 0.1, 0.9, 0.92);
  part(g, rb(0.1, 0.1, 0.5, 0.04), dark, 0, 0.8, -0.65).rotation.x = 0.5;
  const legs = [
    limb(g, dark, -0.17, 0.5, 0.4, 0.13, 0.5),
    limb(g, dark, 0.17, 0.5, 0.4, 0.13, 0.5),
    limb(g, dark, -0.17, 0.5, -0.4, 0.13, 0.5),
    limb(g, dark, 0.17, 0.5, -0.4, 0.13, 0.5),
  ];
  return { group: g, legs, mats: [fur, dark, eye] };
}

function buildBandit(): Model {
  const g = new THREE.Group();
  const skin = stdMat(0xb08868),
    cloth = stdMat(0x3b3025),
    dark = stdMat(0x1b1712),
    pants = stdMat(0x2c261d),
    wood = stdMat(0x5a3b22);
  part(g, rb(0.5, 0.6, 0.3, 0.06), cloth, 0, 1.15, 0);
  part(g, rb(0.52, 0.07, 0.32, 0.02), dark, 0, 0.88, 0);
  part(g, rb(0.22, 0.24, 0.24, 0.06), skin, 0, 1.6, 0);
  part(g, rb(0.27, 0.2, 0.3, 0.07), dark, 0, 1.69, -0.02);
  part(g, rb(0.26, 0.1, 0.26, 0.04), dark, 0, 1.47, 0);
  const legs = [
    limb(g, pants, -0.12, 0.85, 0, 0.16, 0.85),
    limb(g, pants, 0.12, 0.85, 0, 0.16, 0.85),
  ];
  limb(g, cloth, -0.34, 1.42, 0, 0.13, 0.55);
  const armR = limb(g, cloth, 0.34, 1.42, 0, 0.13, 0.55);
  part(armR, rb(0.1, 0.1, 0.1, 0.03), skin, 0, -0.58, 0);
  const club = part(
    armR,
    new THREE.CylinderGeometry(0.04, 0.075, 0.85, 8),
    wood,
    0,
    -0.6,
    0.25
  );
  club.rotation.x = 1.3;
  return { group: g, legs, arm: armR, mats: [skin, cloth, dark, pants, wood] };
}

function buildSkeleton(): Model {
  const g = new THREE.Group();
  const bone = stdMat(0xd9d3be),
    dbone = stdMat(0x8a8470),
    eye = stdMat(0x000000, 0xffa040, 3),
    metal = stdMat(0x4a4a4a);
  for (const y of [1.05, 1.18, 1.31])
    part(g, rb(0.4, 0.04, 0.2, 0.015), dbone, 0, y, 0);
  part(g, rb(0.06, 0.6, 0.06, 0.02), bone, 0, 1.15, -0.03);
  part(g, rb(0.3, 0.12, 0.18, 0.04), bone, 0, 0.88, 0);
  part(g, rb(0.24, 0.26, 0.25, 0.07), bone, 0, 1.62, 0);
  part(g, rb(0.16, 0.07, 0.18, 0.03), bone, 0, 1.47, 0.01);
  part(g, new THREE.BoxGeometry(0.05, 0.04, 0.02), eye, -0.06, 1.65, 0.125);
  part(g, new THREE.BoxGeometry(0.05, 0.04, 0.02), eye, 0.06, 1.65, 0.125);
  const legs = [
    limb(g, bone, -0.1, 0.82, 0, 0.08, 0.82),
    limb(g, bone, 0.1, 0.82, 0, 0.08, 0.82),
  ];
  limb(g, bone, -0.27, 1.38, 0, 0.07, 0.6);
  const armR = limb(g, bone, 0.27, 1.38, 0, 0.07, 0.6);
  const sword = part(armR, rb(0.05, 0.8, 0.015, 0.005), metal, 0, -0.55, 0.22);
  sword.rotation.x = 1.3;
  return { group: g, legs, arm: armR, mats: [bone, dbone, eye, metal] };
}

const BUILDERS: Record<MobKind, () => Model> = {
  wolf: buildWolf,
  bandit: buildBandit,
  skeleton: buildSkeleton,
};

export class Mob {
  state: "idle" | "chase" | "windup" | "dead" = "idle";
  cd = 0;
  windupT = 0;
  swingT = 0;
  hurtT = 0;
  deathT = 0;
  phase = 0;
  moving = false;
  remove = false;
  flashing = false;
  facing = Math.random() * Math.PI * 2;
  wanderT = 0;
  wanderAng = 0;
  wandering = false;
  readonly kb = new THREE.Vector3();
  readonly pos = new THREE.Vector3();
  readonly def: MobDef;
  readonly maxHp: number;
  hp: number;
  readonly bar = new THREE.Group();
  private fg: THREE.Mesh;
  readonly base: { c: THREE.Color; i: number }[];

  constructor(readonly kind: MobKind, readonly model: Model) {
    this.def = MOB_DEFS[kind];
    this.hp = this.maxHp = this.def.hp;
    this.base = model.mats.map((m) => ({
      c: m.emissive.clone(),
      i: m.emissiveIntensity,
    }));
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.12),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.7,
        depthTest: false,
      })
    );
    this.fg = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xc02a2a, depthTest: false })
    );
    this.fg.position.z = 0.001;
    bg.renderOrder = 20;
    this.fg.renderOrder = 21;
    this.bar.add(bg, this.fg);
    this.bar.visible = false;
  }

  setRatio(r: number): void {
    const v = Math.max(0.001, r);
    this.fg.scale.x = v;
    this.fg.position.x = -(1 - v) * 0.5;
  }

  drops(): Drop[] {
    return this.def.drops();
  }
}

export class MobManager {
  readonly mobs: Mob[] = [];
  private spawnT = 8;
  pick: (x: number, z: number) => MobKind = () => "wolf";
  constructor(
    private scene: THREE.Scene,
    private getHeight: (x: number, z: number) => number,
    private collision: Collision
  ) {}

  aliveCount(): number {
    return this.mobs.filter((m) => m.state !== "dead").length;
  }

  nearestAlive(pos: THREE.Vector3): { x: number; z: number } | null {
    let best: Mob | null = null,
      bd = Infinity;
    for (const m of this.mobs) {
      if (m.state === "dead") continue;
      const d = Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    return best ? { x: best.pos.x, z: best.pos.z } : null;
  }

  spawn(kind: MobKind, x: number, z: number): Mob {
    const mob = new Mob(kind, BUILDERS[kind]());
    mob.pos.set(x, this.getHeight(x, z), z);
    mob.model.group.position.copy(mob.pos);
    this.scene.add(mob.model.group, mob.bar);
    this.mobs.push(mob);
    return mob;
  }

  clear(): void {
    for (const m of this.mobs) this.dispose(m);
    this.mobs.length = 0;
  }

  /** Aplica dano em um arco à frente. Retorna os que morreram agora. */
  hit(
    origin: THREE.Vector3,
    fwd: THREE.Vector3,
    range: number,
    damage: number
  ): Mob[] {
    const killed: Mob[] = [];
    for (const m of this.mobs) {
      if (m.state === "dead") continue;
      const dx = m.pos.x - origin.x,
        dz = m.pos.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d - m.def.radius > range) continue;
      const dot = d > 0.001 ? (dx * fwd.x + dz * fwd.z) / d : 1;
      if (d > 1.2 && dot < 0.25) continue;
      m.hp -= damage;
      m.hurtT = 0.18;
      m.flashing = true;
      if (d > 0.001) m.kb.set((dx / d) * 6, 0, (dz / d) * 6);
      if (m.state === "idle") m.state = "chase";
      if (m.hp <= 0) {
        m.hp = 0;
        m.state = "dead";
        m.deathT = 0;
        killed.push(m);
      }
      m.setRatio(m.hp / m.maxHp);
    }
    return killed;
  }

  update(
    dt: number,
    player: PlayerController,
    camera: THREE.Camera,
    maxMobs: number
  ): void {
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 12 + Math.random() * 10;
      this.trySpawn(player.position, maxMobs);
    }
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      this.step(m, dt, player, camera);
      if (m.remove) {
        this.dispose(m);
        this.mobs.splice(i, 1);
      }
    }
  }

  private trySpawn(p: THREE.Vector3, maxMobs: number): void {
    if (this.aliveCount() >= maxMobs) return;
    const a = Math.random() * Math.PI * 2,
      d = 30 + Math.random() * 14;
    const x = p.x + Math.cos(a) * d,
      z = p.z + Math.sin(a) * d;
    if (Math.hypot(x, z) < 26) return;
       this.spawn(this.pick(x, z), x, z);
  }

  private dispose(m: Mob): void {
    this.scene.remove(m.model.group, m.bar);
    m.model.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    m.model.mats.forEach((mt) => mt.dispose());
  }

  private step(
    m: Mob,
    dt: number,
    player: PlayerController,
    camera: THREE.Camera
  ): void {
    const def = m.def,
      g = m.model.group;

    if (m.state === "dead") {
      m.deathT += dt;
      g.position.copy(m.pos);
      g.rotation.z = Math.min(Math.PI / 2, m.deathT * 5);
      if (m.deathT > 2.5) g.position.y = m.pos.y - (m.deathT - 2.5) * 0.6;
      m.bar.visible = false;
      if (m.deathT > 5) m.remove = true;
      return;
    }

    const dx = player.position.x - m.pos.x,
      dz = player.position.z - m.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 85) {
      m.remove = true;
      return;
    }

    m.cd -= dt;
    if (m.hurtT > 0) {
      m.hurtT -= dt;
      m.model.mats.forEach((mt) => {
        mt.emissive.setRGB(1, 0.15, 0.1);
        mt.emissiveIntensity = 1.2;
      });
    } else if (m.flashing) {
      m.flashing = false;
      m.model.mats.forEach((mt, i) => {
        mt.emissive.copy(m.base[i].c);
        mt.emissiveIntensity = m.base[i].i;
      });
    }

    if (m.state === "idle" && dist < def.aggro) m.state = "chase";
    else if (m.state === "chase" && dist > def.aggro * 1.7) m.state = "idle";

    let mx = 0,
      mz = 0,
      speed = 0;
    const toPlayer = Math.atan2(dx, dz);
    let target = m.facing;

    if (m.state === "idle") {
      m.wanderT -= dt;
      if (m.wanderT <= 0) {
        m.wanderT = 2 + Math.random() * 3;
        m.wandering = Math.random() < 0.5;
        m.wanderAng = Math.random() * Math.PI * 2;
      }
      if (m.wandering) {
        mx = Math.sin(m.wanderAng);
        mz = Math.cos(m.wanderAng);
        speed = 1.2;
        target = m.wanderAng;
      }
    } else if (m.state === "chase") {
      target = toPlayer;
      if (dist > def.range * 0.8) {
        mx = dx / dist;
        mz = dz / dist;
        speed = def.speed;
      } else if (m.cd <= 0) {
        m.state = "windup";
        m.windupT = def.windup;
      }
    } else if (m.state === "windup") {
      target = toPlayer;
      m.windupT -= dt;
      if (m.windupT <= 0) {
        if (dist < def.range * 1.35) player.takeDamage(def.damage, m.pos);
        m.cd = def.cooldown;
        m.swingT = 0.18;
        m.state = "chase";
      }
    }

    let d = target - m.facing;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    m.facing += d * Math.min(1, dt * 8);

    m.pos.x += mx * speed * dt + m.kb.x * dt;
    m.pos.z += mz * speed * dt + m.kb.z * dt;
    m.kb.multiplyScalar(Math.exp(-8 * dt));
    for (const o of this.mobs) {
      if (o === m || o.state === "dead") continue;
      const ox = m.pos.x - o.pos.x,
        oz = m.pos.z - o.pos.z,
        od = Math.hypot(ox, oz);
      if (od < 0.9 && od > 0.001) {
        m.pos.x += (ox / od) * dt * 1.5;
        m.pos.z += (oz / od) * dt * 1.5;
      }
    }
    this.collision.resolve(m.pos, def.radius);
    m.pos.y = this.getHeight(m.pos.x, m.pos.z);
    m.moving = speed > 0.1;

    if (m.moving) m.phase += dt * (m.state === "chase" ? 11 : 6);
    const sw = m.moving ? Math.sin(m.phase) * 0.7 : 0;
    const legs = m.model.legs;
    if (m.kind === "wolf") {
      legs[0].rotation.x = sw;
      legs[1].rotation.x = -sw;
      legs[2].rotation.x = -sw;
      legs[3].rotation.x = sw;
      g.rotation.x =
        m.state === "windup" ? -0.3 * (1 - m.windupT / def.windup) : 0;
    } else {
      legs[0].rotation.x = sw;
      legs[1].rotation.x = -sw;
      const arm = m.model.arm;
      if (arm) {
        let t = m.moving ? -Math.sin(m.phase) * 0.4 : -0.15;
        if (m.state === "windup") {
          const a = 1 - m.windupT / def.windup;
          t = lerp(-0.3, -2.4, a * a);
        }
        if (m.swingT > 0) {
          m.swingT -= dt;
          t = 0.9;
        }
        arm.rotation.x = lerp(arm.rotation.x, t, Math.min(1, dt * 16));
      }
    }

    g.position.copy(m.pos);
    g.rotation.y = m.facing;
    g.rotation.z = 0;

    m.bar.visible = m.hp < m.maxHp;
    m.bar.position.set(m.pos.x, m.pos.y + def.height + 0.35, m.pos.z);
    m.bar.quaternion.copy(camera.quaternion);
  }
}
