import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GeometryBuilder } from '../engine/GeometryBuilder';
import { MaterialFactory } from '../engine/MaterialFactory';
import type { ItemId, MatId } from '../data/ItemData';

export type RigSlot = 'shield' | 'helmet' | 'chest' | 'gauntlets' | 'greaves';

export interface RigState {
  speed: number;
  sprint: boolean;
  blocking: boolean;
  air: boolean;
  roll: number;
  attack: number;
}

const HIP_H = 1.0;
const PIVOT_Y = 0.9;
const lerp = THREE.MathUtils.lerp;
const damp = THREE.MathUtils.damp;

const rbox = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r);
const limb = (len: number, r0: number, r1: number) => {
  const g = new THREE.CylinderGeometry(r0, r1, len, 8, 1);
  g.translate(0, -len / 2, 0);
  return g;
};
const shadowed = (m: THREE.Mesh) => { m.castShadow = true; return m; };

function makeAxe(head: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const handle = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.8, 8), MaterialFactory.get('wood')));
  handle.position.y = 0.3;
  const hd = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.17, 0.22, 2, 0.015), head));
  hd.position.set(0, 0.62, 0.1);
  const bind = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), MaterialFactory.get('leather')));
  bind.position.y = 0.6;
  g.add(handle, hd, bind);
  return g;
}

function makePickaxe(head: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const handle = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.8, 8), MaterialFactory.get('wood')));
  handle.position.y = 0.3;
  const a = new THREE.ConeGeometry(0.035, 0.32, 6); a.rotateX(Math.PI / 2); a.translate(0, 0.66, 0.16);
  const b = new THREE.ConeGeometry(0.035, 0.32, 6); b.rotateX(-Math.PI / 2); b.translate(0, 0.66, -0.16);
  const hub = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.09, 0.1, 2, 0.02), head));
  hub.position.y = 0.66;
  g.add(handle, hub, shadowed(new THREE.Mesh(a, head)), shadowed(new THREE.Mesh(b, head)));
  return g;
}

function makeBlade(bladeMat: THREE.Material, guardMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.05, 0); s.lineTo(-0.045, 0.5); s.lineTo(-0.01, 0.68); s.lineTo(0.03, 0.62); s.lineTo(0.05, 0.45); s.lineTo(0.05, 0); s.closePath();
  const blade = shadowed(new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 1 }), bladeMat));
  blade.position.z = -0.01;
  const guard = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.04, 0.06, 2, 0.015), guardMat));
  guard.position.y = -0.01;
  const grip = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8), MaterialFactory.get('leather')));
  grip.position.y = -0.12;
  g.add(blade, guard, grip);
  return g;
}

function makeSpear(): THREE.Group {
  const g = new THREE.Group();
  const shaft = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.5, 8), MaterialFactory.get('wood')));
  shaft.position.y = 0.45;
  const tip = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 6), MaterialFactory.get('stone')));
  tip.position.y = 1.34;
  g.add(shaft, tip);
  return g;
}

function makeBuildHammer(): THREE.Group {
  const g = new THREE.Group();
  const handle = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.7, 8), MaterialFactory.get('wood')));
  handle.position.y = 0.25;
  const head = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.13, 0.13, 2, 0.02), MaterialFactory.get('stone')));
  head.position.y = 0.62;
  g.add(handle, head);
  return g;
}

export class PlayerVisualRig {
  readonly root = new THREE.Group();
  private pivot = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private shL = new THREE.Group();
  private shR = new THREE.Group();
  private elL = new THREE.Group();
  private elR = new THREE.Group();
  private hipL = new THREE.Group();
  private hipR = new THREE.Group();
  private knL = new THREE.Group();
  private knR = new THREE.Group();
  private shield: THREE.Group;
  private held: Record<string, THREE.Object3D>;
  private slots = new Map<RigSlot, THREE.Object3D[]>();
  private phase = 0;
  private t = 0;
  private blockBlend = 0;

  constructor() {
    const lea = MaterialFactory.get('leather');
    const steel = MaterialFactory.get('steel');
    const iron = MaterialFactory.get('iron');
    const stone = MaterialFactory.get('stone');
    const wood = MaterialFactory.get('wood');
    const leaDark = new THREE.MeshStandardMaterial({ color: 0x2d1c10, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb48a68, roughness: 0.75 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9 });
    const tunic = new THREE.MeshStandardMaterial({ color: 0x6e6149, roughness: 0.95 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x3b3228, roughness: 0.95 });

    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material,
                 x = 0, y = 0, z = 0, slot?: RigSlot) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      if (slot) {
        mesh.userData.base = m;
        mesh.userData.alt = m === lea ? steel : iron;
        this.tag(slot, mesh);
      }
      return mesh;
    };

    this.root.add(this.pivot);
    this.pivot.add(this.hips);
    this.hips.add(this.torso);
    this.torso.position.y = 0.1;

    add(this.hips, rbox(0.36, 0.18, 0.22, 0.04), pants);
    add(this.hips, rbox(0.38, 0.05, 0.24, 0.02), lea, 0, 0.06, 0);

    const buildLeg = (hip: THREE.Group, knee: THREE.Group, x: number) => {
      hip.position.set(x, -0.06, 0);
      this.hips.add(hip);
      add(hip, limb(0.45, 0.08, 0.06), pants);
      add(hip, rbox(0.14, 0.18, 0.15, 0.04), lea, 0, -0.16, 0, 'greaves');
      knee.position.y = -0.45;
      hip.add(knee);
      add(knee, limb(0.43, 0.06, 0.045), pants);
      add(knee, rbox(0.11, 0.08, 0.24, 0.03), skin, 0, -0.43, 0.05);
      add(knee, rbox(0.12, 0.26, 0.12, 0.035), lea, 0, -0.2, 0.01, 'greaves');
      add(knee, rbox(0.13, 0.12, 0.28, 0.035), leaDark, 0, -0.42, 0.06, 'greaves');
    };
    buildLeg(this.hipL, this.knL, 0.1);
    buildLeg(this.hipR, this.knR, -0.1);

    add(this.torso, rbox(0.4, 0.5, 0.24, 0.08), tunic, 0, 0.28, 0);
    add(this.torso, rbox(0.38, 0.07, 0.23, 0.03), lea, 0, 0.04, 0);
    add(this.torso, rbox(0.46, 0.46, 0.28, 0.07), lea, 0, 0.3, 0, 'chest');
    add(this.torso, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin, 0, 0.56, 0);

    this.head.position.y = 0.6;
    this.torso.add(this.head);
    add(this.head, rbox(0.17, 0.21, 0.19, 0.05), skin, 0, 0.12, 0);
    add(this.head, rbox(0.185, 0.07, 0.205, 0.04), hair, 0, 0.215, -0.005);
    add(this.head, new THREE.BoxGeometry(0.03, 0.02, 0.01), pants, -0.04, 0.14, 0.096);
    add(this.head, new THREE.BoxGeometry(0.03, 0.02, 0.01), pants, 0.04, 0.14, 0.096);
    add(this.head, rbox(0.2, 0.11, 0.23, 0.045), lea, 0, 0.23, -0.005, 'helmet');
    add(this.head, rbox(0.2, 0.03, 0.08, 0.015), leaDark, 0, 0.19, 0.12, 'helmet');

    const buildArm = (sh: THREE.Group, el: THREE.Group, x: number) => {
      sh.position.set(x, 0.5, 0);
      this.torso.add(sh);
      const pauldron = new THREE.LatheGeometry([
        new THREE.Vector2(0.001, 0.1), new THREE.Vector2(0.07, 0.09),
        new THREE.Vector2(0.12, 0.05), new THREE.Vector2(0.15, -0.01)], 10);
      add(sh, pauldron, lea, 0, 0, 0, 'chest');
      add(sh, limb(0.3, 0.055, 0.045), tunic);
      el.position.y = -0.3;
      sh.add(el);
      add(el, limb(0.28, 0.045, 0.035), skin);
      add(el, rbox(0.07, 0.09, 0.08, 0.025), skin, 0, -0.32, 0);
      add(el, rbox(0.09, 0.18, 0.09, 0.03), lea, 0, -0.13, 0, 'gauntlets');
      add(el, rbox(0.09, 0.1, 0.1, 0.03), leaDark, 0, -0.32, 0, 'gauntlets');
    };
    buildArm(this.shL, this.elL, 0.29);
    buildArm(this.shR, this.elR, -0.29);

    this.held = {
      stone_axe: makeAxe(stone), iron_axe: makeAxe(steel),
      stone_pickaxe: makePickaxe(stone), iron_pickaxe: makePickaxe(steel),
      hammer: makeBuildHammer(),
      wood_sword: makeBlade(wood, wood), stone_sword: makeBlade(stone, wood),
      iron_sword: GeometryBuilder.createSword(), stone_spear: makeSpear(),
    };
    for (const o of Object.values(this.held)) {
      o.position.set(0, -0.33, 0);
      o.rotation.x = 1.1;
      o.visible = false;
      this.elR.add(o);
    }

    this.shield = GeometryBuilder.createShield();
    this.shield.scale.setScalar(0.8);
    this.torso.add(this.shield);
    this.tag('shield', this.shield);
  }

  private tag(slot: RigSlot, o: THREE.Object3D): void {
    o.visible = false;
    const list = this.slots.get(slot);
    if (list) list.push(o); else this.slots.set(slot, [o]);
  }

  setEquipped(slot: RigSlot, on: boolean, mat: MatId = 'leather'): void {
    this.slots.get(slot)?.forEach((o) => {
      o.visible = on;
      if (on && o.userData.base) (o as THREE.Mesh).material = mat === 'iron' ? o.userData.alt : o.userData.base;
    });
  }

  setHeld(id: ItemId | null): void {
    for (const k of Object.keys(this.held)) this.held[k].visible = k === id;
  }

  update(dt: number, s: RigState): void {
    this.t += dt;
    const sp = THREE.MathUtils.clamp(s.speed, 0, 1.4);
    this.phase += dt * (2.5 + sp * 7);
    const amp = 0.75 * Math.min(sp, 1) * (s.sprint ? 1.2 : 1);
    const w = Math.sin(this.phase);
    const breathe = Math.sin(this.t * 1.7);

    this.hipL.rotation.x = -w * amp;
    this.hipR.rotation.x = w * amp;
    this.knL.rotation.x = Math.max(0, Math.sin(this.phase + 1.3)) * amp * 1.3;
    this.knR.rotation.x = Math.max(0, Math.sin(this.phase + 1.3 + Math.PI)) * amp * 1.3;
    this.hips.position.y = HIP_H - PIVOT_Y - Math.abs(w) * 0.035 * sp + breathe * 0.004;
    this.pivot.position.y = PIVOT_Y;
    this.pivot.rotation.set(0.12 * sp * (s.sprint ? 1 : 0.4), 0, 0);
    this.torso.rotation.set(breathe * 0.012, -w * 0.18 * sp, 0);
    this.head.rotation.set(0, w * 0.1 * sp, 0);
    this.shR.rotation.set(w * amp * 0.6, 0, -0.06);
    this.elR.rotation.x = -0.25;
    this.shL.rotation.set(-w * amp * 0.6, 0, 0.06);
    this.elL.rotation.x = -0.2;

    if (s.air && s.roll < 0) {
      this.hipL.rotation.x = -0.8; this.hipR.rotation.x = 0.25;
      this.knL.rotation.x = 1.1; this.knR.rotation.x = 0.5;
      this.shL.rotation.set(-0.6, 0, 0.5); this.shR.rotation.set(-0.6, 0, -0.5);
    }

    this.blockBlend = damp(this.blockBlend, s.blocking ? 1 : 0, 12, dt);
    const b = this.blockBlend;
    this.shL.rotation.x = lerp(this.shL.rotation.x, -1.0, b);
    this.elL.rotation.x = lerp(this.elL.rotation.x, -1.3, b);
    this.shield.position.set(lerp(0.0, 0.1, b), 0.3, lerp(-0.22, 0.3, b));
    this.shield.rotation.y = lerp(Math.PI, 0.05, b);

    if (s.attack >= 0) {
      const a = s.attack;
      let ang: number, tw: number;
      if (a < 0.3) {
        const k = a / 0.3;
        ang = lerp(0, -2.7, k * (2 - k)); tw = lerp(0, -0.6, k);
      } else if (a < 0.55) {
        const k = (a - 0.3) / 0.25;
        ang = lerp(-2.7, -0.2, k * k); tw = lerp(-0.6, 0.7, k);
      } else {
        const k = (a - 0.55) / 0.45;
        ang = lerp(-0.2, 0, k); tw = lerp(0.7, 0, k);
      }
      this.shR.rotation.x = ang;
      this.elR.rotation.x = -0.3;
      this.torso.rotation.y += tw;
    }

    if (s.roll >= 0) {
      const r = s.roll;
      this.pivot.rotation.x = r * Math.PI * 2;
      this.pivot.position.y = PIVOT_Y - 0.3 * Math.sin(Math.PI * r);
      this.hipL.rotation.x = this.hipR.rotation.x = -1.5;
      this.knL.rotation.x = this.knR.rotation.x = 1.9;
      this.shL.rotation.x = this.shR.rotation.x = -0.8;
      this.elL.rotation.x = this.elR.rotation.x = -1.5;
      this.torso.rotation.x = 0.5;
    }
  }
}