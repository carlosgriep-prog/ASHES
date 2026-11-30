import * as THREE from "three";

/** `top` = altura absoluta (y) do topo. Sem `top`, o obstáculo é alto demais para pular. */
export interface Circle {
  x: number;
  z: number;
  r: number;
  top?: number;
}
export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  top?: number;
}

export class Collision {
  private statics: Circle[] = [];
  private dynamic: Circle[] = [];
  private boxes: Box[] = [];
  private dynBoxes: Box[] = [];
  private platforms: Box[] = [];

  addCircle(c: Circle): Circle {
    this.statics.push(c);
    return c;
  }
  removeCircle(c: Circle): void {
    const i = this.statics.indexOf(c);
    if (i >= 0) this.statics.splice(i, 1);
  }
  addBox(b: Box): Box {
    this.boxes.push(b);
    return b;
  }
  removeBox(b: Box): void {
    const i = this.boxes.indexOf(b);
    if (i >= 0) this.boxes.splice(i, 1);
  }
  addPlatform(b: Box): Box {
    this.platforms.push(b);
    return b;
  }
  removePlatform(b: Box): void {
    const i = this.platforms.indexOf(b);
    if (i >= 0) this.platforms.splice(i, 1);
  }
  setDynamic(list: Circle[]): void {
    this.dynamic = list;
  }
  setDynamicBoxes(list: Box[]): void {
    this.dynBoxes = list;
  }

  resolve(pos: THREE.Vector3, radius: number): void {
    for (let it = 0; it < 3; it++) {
      for (const c of this.statics) this.pushCircle(pos, radius, c);
      for (const c of this.dynamic) this.pushCircle(pos, radius, c);
      for (const b of this.boxes) this.pushBox(pos, radius, b);
      for (const b of this.dynBoxes) this.pushBox(pos, radius, b);
    }
  }

  /** Maior superfície em que dá para pisar (topo de pedra baixa, piso construído...). */
  supportY(x: number, z: number, y: number): number {
    let best = -Infinity;
    const test = (top: number) => {
      if (top <= y + 0.45 && top > best) best = top;
    };
    for (const list of [this.statics, this.dynamic]) {
      for (const c of list) {
        if (c.top === undefined || !isFinite(c.top)) continue;
        const dx = x - c.x,
          dz = z - c.z,
          r = c.r * 0.95;
        if (dx * dx + dz * dz < r * r) test(c.top);
      }
    }
    for (const list of [this.boxes, this.dynBoxes, this.platforms]) {
      for (const b of list) {
        if (b.top === undefined || !isFinite(b.top)) continue;
        if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) test(b.top);
      }
    }
    return best;
  }

  private pushCircle(pos: THREE.Vector3, radius: number, c: Circle): void {
    if (c.top !== undefined && pos.y >= c.top - 0.05) return; // pulou por cima
    const dx = pos.x - c.x,
      dz = pos.z - c.z;
    const min = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2);
    if (d < 1e-4) {
      pos.x += min;
      return;
    }
    const k = (min - d) / d;
    pos.x += dx * k;
    pos.z += dz * k;
  }

  private pushBox(pos: THREE.Vector3, radius: number, b: Box): void {
    if (b.top !== undefined && pos.y >= b.top - 0.05) return;
    const cx = Math.min(b.maxX, Math.max(b.minX, pos.x));
    const cz = Math.min(b.maxZ, Math.max(b.minZ, pos.z));
    const dx = pos.x - cx,
      dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) return;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const k = (radius - d) / d;
      pos.x += dx * k;
      pos.z += dz * k;
    } else {
      const l = pos.x - b.minX,
        r = b.maxX - pos.x,
        f = pos.z - b.minZ,
        n = b.maxZ - pos.z;
      const m = Math.min(l, r, f, n);
      if (m === l) pos.x = b.minX - radius;
      else if (m === r) pos.x = b.maxX + radius;
      else if (m === f) pos.z = b.minZ - radius;
      else pos.z = b.maxZ + radius;
    }
  }
}
