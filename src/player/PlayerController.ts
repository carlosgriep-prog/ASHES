import * as THREE from 'three';
import { PlayerVisualRig } from './PlayerVisualRig';
import type { Collision } from '../engine/Collision';
import { Inventory } from '../gameplay/Inventory';
import { ITEMS, type ItemDef, type ItemId, type EquipSlot, type Recipe } from '../data/ItemData';

export type DamageResult = 'hit' | 'blocked' | 'dodged' | 'dead';
export type PrimaryMode = 'gather' | 'attack';
export interface Equipped { id: ItemId; dur: number; }

export class PlayerController {
  readonly rig = new PlayerVisualRig();
  readonly position = new THREE.Vector3(0, 0, 7);
  readonly inv = new Inventory();
  readonly equipment: Record<EquipSlot, Equipped | null> = { helmet: null, chest: null, gauntlets: null, greaves: null, shield: null };
  readonly counters = {
    moveDist: 0, look: 0, sprint: 0, jumps: 0, rolls: 0, block: 0, gathers: 0, axeGathers: 0, pickGathers: 0,
    attacks: 0, kills: 0, craftOpens: 0, invOpens: 0, mapOpens: 0, markers: 0,
  };
  enabled = false;
  suppressPrimary = false;
  readonly maxStamina = 100;
  readonly maxHealth = 100;
  stamina = 100;
  health = 100;

  primaryMode?: () => PrimaryMode;
  onGatherImpact?: () => void;
  onAttackImpact?: (damage: number, range: number) => void;
  onHurt?: (result: DamageResult, amount: number) => void;
  onDeath?: () => void;
  onBreak?: (name: string) => void;
  onEquipChange?: () => void;

  private yaw = 0;
  private pitch = 0.3;
  private dist = 5.2;
  private facing = Math.PI;
  private keys = new Set<string>();
  private rmb = false;
  private attackQueued = false;
  private rollQueued = false;
  private jumpQueued = false;
  private attackT = -1;
  private rollT = -1;
  private impactDone = true;
  private pendingGather = false;
  private rollDir = new THREE.Vector3();
  private staminaDelay = 0;
  private vy = 0;
  private grounded = true;
  private blocking = false;
  private sinceHurt = 99;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private getHeight: (x: number, z: number) => number,
    private collision: Collision,
  ) {
    this.position.y = getHeight(this.position.x, this.position.z);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', (e) => { if (e.button === 2) this.rmb = false; });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
      if (this.enabled) this.dist = THREE.MathUtils.clamp(this.dist + e.deltaY * 0.004, 2.5, 9);
    });
    this.inv.subscribe(() => this.refreshHeld());
  }

  // ───────── Inventário e equipamento ─────────
  get heldDef(): ItemDef | null {
    const s = this.inv.selectedStack();
    if (!s) return null;
    const def = ITEMS[s.id];
    return def.kind === 'tool' || def.kind === 'weapon' ? def : null;
  }
  get heldId(): ItemId | null { return this.heldDef ? this.heldDef.id : null; }
  private refreshHeld(): void { this.rig.setHeld(this.heldId); }

  owns(id: ItemId): boolean {
    return this.inv.count(id) > 0 || Object.values(this.equipment).some((e) => e?.id === id);
  }

  get defense(): number {
    let n = 0;
    for (const e of Object.values(this.equipment)) if (e) n += ITEMS[e.id].defense ?? 0;
    return n;
  }

  canAfford(r: { cost: Partial<Record<ItemId, number>> }): boolean {
    return (Object.entries(r.cost) as [ItemId, number][]).every(([k, n]) => this.inv.count(k) >= n);
  }

  craft(r: Recipe): { ok: boolean; reason?: string } {
    const def = ITEMS[r.id];
    if (def.slot && this.equipment[def.slot]) return { ok: false, reason: 'Já equipado' };
    if (def.dur && !def.slot && this.owns(r.id)) return { ok: false, reason: 'Você já tem isso' };
    if (!this.canAfford(r)) return { ok: false, reason: 'Faltam recursos' };
    const cost = Object.entries(r.cost) as [ItemId, number][];
    cost.forEach(([k, n]) => this.inv.remove(k, n));
    if (def.slot) { this.equipItem(r.id); return { ok: true }; }
    if (this.inv.add(r.id, r.count ?? 1) > 0) {
      cost.forEach(([k, n]) => this.inv.add(k, n));
      return { ok: false, reason: 'Inventário cheio' };
    }
    return { ok: true };
  }

  equipItem(id: ItemId, dur?: number): void {
    const def = ITEMS[id];
    if (!def.slot) return;
    this.equipment[def.slot] = { id, dur: dur ?? def.dur ?? 1 };
    this.rig.setEquipped(def.slot, true, def.mat);
    this.onEquipChange?.();
  }

  unequip(slot: EquipSlot): boolean {
    const e = this.equipment[slot];
    if (!e) return false;
    if (this.inv.add(e.id, 1, e.dur) > 0) return false;
    this.equipment[slot] = null;
    this.rig.setEquipped(slot, false);
    this.onEquipChange?.();
    return true;
  }

  /** Equipa a peça que está no espaço i do inventário (troca com a atual). */
  equipFromSlot(i: number): string | null {
    const s = this.inv.slots[i];
    if (!s) return null;
    const def = ITEMS[s.id];
    if (!def.slot) return null;
    const old = this.equipment[def.slot];
    this.inv.setSlot(i, old ? { id: old.id, count: 1, dur: old.dur } : null);
    this.equipItem(s.id, s.dur);
    return `Equipado: ${def.name}`;
  }

  useSlot(i: number): string | null {
    const s = this.inv.slots[i];
    if (!s) return null;
    const def = ITEMS[s.id];
    if (def.kind !== 'consumable' || !def.heal) return null;
    if (this.health >= this.maxHealth) return 'Sua vida já está cheia';
    this.health = Math.min(this.maxHealth, this.health + def.heal);
    this.inv.removeAt(i, 1);
    return `+${def.heal} Vida`;
  }
  useSelected(): string | null { return this.useSlot(this.inv.selected); }

  /** Gasta durabilidade do item selecionado. */
  damageHeld(n: number): void {
    const s = this.inv.selectedStack();
    if (!s) return;
    const name = ITEMS[s.id].name;
    if (this.inv.damageAt(this.inv.selected, n) === 'broke') this.onBreak?.(name);
  }

  private wear(slot: EquipSlot, n: number): void {
    const e = this.equipment[slot];
    if (!e) return;
    e.dur -= n;
    if (e.dur <= 0) {
      this.equipment[slot] = null;
      this.rig.setEquipped(slot, false);
      this.onBreak?.(ITEMS[e.id].name);
    }
    this.onEquipChange?.();
  }

  // ───────── Combate / estado ─────────
  get invincible(): boolean { return this.rollT > 0.1 && this.rollT < 0.8; }
  get facingDir(): THREE.Vector3 { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  get cameraYaw(): number { return this.yaw; }

  takeDamage(amount: number, from: THREE.Vector3): DamageResult {
    if (this.health <= 0) return 'dead';
    if (this.invincible) { this.onHurt?.('dodged', 0); return 'dodged'; }
    let dmg = amount * (1 - Math.min(0.6, this.defense / 100));
    let result: DamageResult = 'hit';
    if (this.blocking && this.stamina > 0) {
      const dx = from.x - this.position.x, dz = from.z - this.position.z, l = Math.hypot(dx, dz) || 1;
      if ((dx * Math.sin(this.facing) + dz * Math.cos(this.facing)) / l > 0.1) {
        this.stamina = Math.max(0, this.stamina - amount * 1.2);
        dmg *= 0.2; result = 'blocked';
        this.wear('shield', 2);
      }
    }
    if (result === 'hit') (['helmet', 'chest', 'gauntlets', 'greaves'] as EquipSlot[]).forEach((s) => this.wear(s, 1));
    this.health -= dmg;
    this.sinceHurt = 0;
    this.onHurt?.(result, dmg);
    if (this.health <= 0) { this.health = 0; this.onDeath?.(); return 'dead'; }
    return result;
  }

  respawn(): void {
    this.position.set(0, 0, 7);
    this.position.y = this.getHeight(0, 7);
    this.vy = 0; this.grounded = true;
    this.health = this.maxHealth; this.stamina = this.maxStamina;
    this.attackT = -1; this.rollT = -1; this.sinceHurt = 99;
    this.camera.position.set(this.position.x, this.position.y + 4, this.position.z + 6);
  }

  clearInput(): void {
    this.keys.clear();
    this.rmb = false;
    this.attackQueued = this.rollQueued = this.jumpQueued = false;
  }

  // ───────── Entrada ─────────
  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    this.keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.jumpQueued = true; }
    if (e.code === 'KeyQ' && !e.repeat) this.rollQueued = true;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 8) this.inv.select(n - 1);
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.enabled || document.pointerLockElement !== this.dom) return;
    this.yaw -= e.movementX * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.0025, -0.2, 1.2);
    this.counters.look += Math.abs(e.movementX) * 0.0025;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.enabled || this.suppressPrimary) return;
    if (e.button === 0) this.attackQueued = true;
    if (e.button === 2) this.rmb = true;
  };

  update(dt: number): void {
    if (!this.enabled) return;
    const k = this.keys;
    if (k.has('ArrowLeft')) { this.yaw += dt * 2; this.counters.look += dt * 2; }
    if (k.has('ArrowRight')) { this.yaw -= dt * 2; this.counters.look += dt * 2; }

    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const side = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const mv = new THREE.Vector3(-sy * fwd + cy * side, 0, -cy * fwd - sy * side);
    const hasInput = mv.lengthSq() > 0;
    if (hasInput) mv.normalize();

    this.blocking = this.rmb && this.equipment.shield !== null && this.rollT < 0 && this.attackT < 0;
    const blocking = this.blocking;

    if (this.rollQueued) {
      this.rollQueued = false;
      if (this.rollT < 0 && this.stamina >= 18) {
        this.rollT = 0; this.stamina -= 18; this.staminaDelay = 0.6; this.attackT = -1;
        this.counters.rolls++;
        if (hasInput) this.rollDir.copy(mv);
        else this.rollDir.set(Math.sin(this.facing), 0, Math.cos(this.facing));
        this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
      }
    }
    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (this.grounded && this.rollT < 0 && this.stamina >= 5) {
        this.vy = 6.8; this.grounded = false;
        this.stamina -= 5; this.staminaDelay = Math.max(this.staminaDelay, 0.4);
        this.counters.jumps++;
      }
    }
    if (this.attackQueued) {
      this.attackQueued = false;
      if (this.attackT < 0 && this.rollT < 0 && this.stamina >= 6) {
        const mode = this.primaryMode?.() ?? 'attack';
        this.pendingGather = mode === 'gather';
        this.attackT = 0; this.impactDone = false;
        this.stamina -= mode === 'gather' ? 4 : 10;
        this.staminaDelay = 0.6;
        if (mode === 'attack') this.counters.attacks++;
      }
    }

    const sprint = k.has('ShiftLeft') && hasInput && this.stamina > 1 && !blocking && this.attackT < 0 && this.rollT < 0;
    let speed = sprint ? 6.5 : 3.4;
    if (blocking) speed = 1.7;
    if (this.attackT >= 0) speed *= 0.35;

    const vel = new THREE.Vector3();
    if (this.rollT >= 0) {
      this.rollT += dt / 0.6;
      if (this.rollT >= 1) this.rollT = -1;
      else vel.copy(this.rollDir).multiplyScalar(8);
    } else {
      if (hasInput) vel.copy(mv).multiplyScalar(speed);
      const target = blocking ? Math.atan2(-sy, -cy) : hasInput ? Math.atan2(mv.x, mv.z) : this.facing;
      let d = target - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    if (this.attackT >= 0) {
      this.attackT += dt / 0.5;
      if (!this.impactDone && this.attackT >= 0.4) {
        this.impactDone = true;
        if (this.pendingGather) this.onGatherImpact?.();
        else {
          const def = this.heldDef;
          this.onAttackImpact?.(def?.damage ?? 4, def?.reach ?? (def?.tool === 'sword' ? 2.9 : 2.4));
          if (def) this.damageHeld(def.tool === 'sword' || def.tool === 'spear' ? 1 : 2);
        }
      }
      if (this.attackT >= 1) this.attackT = -1;
    }

    if (sprint) { this.stamina = Math.max(0, this.stamina - 8 * dt); this.staminaDelay = 0.4; this.counters.sprint += dt; }
    else if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else this.stamina = Math.min(this.maxStamina, this.stamina + (blocking ? 14 : 28) * dt);
    if (blocking) this.counters.block += dt;

    this.sinceHurt += dt;
    if (this.sinceHurt > 6 && this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + 1.5 * dt);

    const bx = this.position.x, bz = this.position.z;
    this.position.x += vel.x * dt;
    this.position.z += vel.z * dt;
    this.collision.resolve(this.position, 0.4);
    this.counters.moveDist += Math.hypot(this.position.x - bx, this.position.z - bz);

    const gy = this.getHeight(this.position.x, this.position.z);
    if (this.grounded && this.vy <= 0) {
      this.position.y = gy;
    } else {
      this.vy -= 20 * dt;
      this.position.y += this.vy * dt;
      if (this.position.y <= gy && this.vy <= 0) { this.position.y = gy; this.vy = 0; this.grounded = true; }
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.facing;
    this.rig.update(dt, {
      speed: vel.length() / 5,
      sprint,
      blocking,
      air: !this.grounded,
      roll: this.rollT,
      attack: this.attackT,
    });

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const cp = Math.cos(this.pitch);
    const tx = this.position.x, ty = this.position.y + 1.5, tz = this.position.z;
    const desired = new THREE.Vector3(
      tx + Math.sin(this.yaw) * cp * this.dist,
      ty + Math.sin(this.pitch) * this.dist,
      tz + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.position.lerp(desired, 1 - Math.exp(-dt * 14));
    const floor = this.getHeight(this.camera.position.x, this.camera.position.z) + 0.6;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    this.camera.lookAt(tx, ty, tz);
  }
}