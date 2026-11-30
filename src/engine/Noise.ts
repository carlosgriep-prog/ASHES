/** Ruído determinístico: value noise 2D (tileável), 3D, fBm e Voronoi tileável. */

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(x: number, y: number, z: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) +
           Math.imul(z | 0, 1440670441) + Math.imul(seed | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (i: number, p: number) => (p > 0 ? ((i % p) + p) % p : i);

/** px/py = período de repetição (0 = sem repetição). */
export function noise2(x: number, y: number, px: number, py: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = fade(x - x0), fy = fade(y - y0);
  const xa = wrap(x0, px), xb = wrap(x0 + 1, px), ya = wrap(y0, py), yb = wrap(y0 + 1, py);
  return lerp(
    lerp(hash(xa, ya, 0, seed), hash(xb, ya, 0, seed), fx),
    lerp(hash(xa, yb, 0, seed), hash(xb, yb, 0, seed), fx),
    fy,
  );
}

export function fbm2(x: number, y: number, px: number, py: number, oct: number, seed: number): number {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * f, y * f, px * f, py * f, seed + i * 17);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

export function noise3(x: number, y: number, z: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = fade(x - x0), fy = fade(y - y0), fz = fade(z - z0);
  const c = (i: number, j: number, k: number) => hash(x0 + i, y0 + j, z0 + k, seed);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz,
  );
}

export function fbm3(x: number, y: number, z: number, oct: number, seed: number): number {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise3(x * f, y * f, z * f, seed + i * 31);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

/** Voronoi tileável. Retorna [F1, F2] em unidades de célula. */
export function voronoi2(x: number, y: number, px: number, py: number, seed: number): [number, number] {
  const cx = Math.floor(x), cy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const wx = wrap(gx, px), wy = wrap(gy, py);
      const dx = gx + hash(wx, wy, 1, seed) - x;
      const dy = gy + hash(wx, wy, 2, seed) - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
  }
  return [f1, f2];
}