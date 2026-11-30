import { ITEMS, type ItemId } from '../data/ItemData';

export interface Stack { id: ItemId; count: number; dur?: number; }
export const HOTBAR = 8;
export const TOTAL = 32;

export class Inventory {
  readonly slots: (Stack | null)[] = new Array(TOTAL).fill(null);
  selected = 0;
  private listeners: (() => void)[] = [];

  subscribe(fn: () => void): void { this.listeners.push(fn); }
  private emit(): void { this.listeners.forEach((f) => f()); }

  /** Retorna quantos itens NÃO couberam. Itens com durabilidade ocupam um espaço cada. */
  add(id: ItemId, count: number, dur?: number): number {
    const def = ITEMS[id];
    let left = count;
    if (def.dur) {
      for (let i = 0; i < TOTAL && left > 0; i++) {
        if (!this.slots[i]) { this.slots[i] = { id, count: 1, dur: dur ?? def.dur }; left--; }
      }
      this.emit();
      return left;
    }
    const max = def.stack;
    for (const s of this.slots) {
      if (left <= 0) break;
      if (s && s.id === id && s.count < max) {
        const n = Math.min(max - s.count, left);
        s.count += n; left -= n;
      }
    }
    for (let i = 0; i < TOTAL && left > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(max, left);
        this.slots[i] = { id, count: n }; left -= n;
      }
    }
    this.emit();
    return left;
  }

  count(id: ItemId): number {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  remove(id: ItemId, count: number): boolean {
    if (this.count(id) < count) return false;
    let left = count;
    for (let i = TOTAL - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const n = Math.min(s.count, left);
        s.count -= n; left -= n;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
    this.emit();
    return true;
  }

  removeAt(i: number, n = 1): void {
    const s = this.slots[i];
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) this.slots[i] = null;
    this.emit();
  }

  setSlot(i: number, s: Stack | null): void { this.slots[i] = s; this.emit(); }

  /** Gasta durabilidade do item no espaço i. */
  damageAt(i: number, n: number): 'none' | 'ok' | 'broke' {
    const s = this.slots[i];
    if (!s || s.dur === undefined) return 'none';
    s.dur -= n;
    if (s.dur <= 0) { this.slots[i] = null; this.emit(); return 'broke'; }
    this.emit();
    return 'ok';
  }

  swap(a: number, b: number): void {
    const t = this.slots[a]; this.slots[a] = this.slots[b]; this.slots[b] = t;
    this.emit();
  }

  select(i: number): void {
    this.selected = Math.max(0, Math.min(HOTBAR - 1, i));
    this.emit();
  }

  selectedStack(): Stack | null { return this.slots[this.selected]; }
}