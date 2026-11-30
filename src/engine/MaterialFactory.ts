import * as THREE from 'three';
import { fbm2, voronoi2 } from './Noise';

type RGB = [number, number, number];
interface Texel { h: number; c: RGB; rough: number; metal: number; }
type Recipe = (u: number, v: number) => Texel;

export type MaterialName =
  | 'stone' | 'wood' | 'iron' | 'rustedIron' | 'steel' | 'soil' | 'bark' | 'leather' | 'crystal' | 'leaf';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixC = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mulC = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = (x: number) => x - Math.floor(x);

const metalRecipe = (rust: number, base: RGB, rough0: number, brushed: number): Recipe => (u, v) => {
  const [f1] = voronoi2(u * 12, v * 12, 12, 12, 5);
  const dent = sstep(0, 0.5, f1);
  const scr = fbm2(u * 96, v * 4, 96, 4, 2, 2);
  const rm = clamp(rust * sstep(0.38, 0.62, fbm2(u * 5, v * 5, 5, 5, 4, 9)) + rust * 0.25 * (1 - dent));
  const k = 0.8 + 0.2 * dent + (scr - 0.5) * brushed;
  const c = mixC(mulC(base, k), mulC([0.42, 0.17, 0.06], 0.7 + scr * 0.6), rm);
  return {
    h: dent * 0.3 + scr * 0.2 * brushed + rm * 0.25, c,
    rough: clamp(mix(rough0, 0.88, rm) + (scr - 0.5) * 0.1 * brushed),
    metal: mix(0.95, 0.2, rm),
  };
};

const RECIPES: Record<string, Recipe> = {
  stone: (u, v) => {
    const big = fbm2(u * 4, v * 4, 4, 4, 4, 1);
    const [f1, f2] = voronoi2(u * 5, v * 5, 5, 5, 2);
    const crack = clamp((f2 - f1) * 7);
    const fine = fbm2(u * 32, v * 32, 32, 32, 3, 3);
    const moss = sstep(0.5, 0.72, fbm2(u * 3, v * 3, 3, 3, 4, 7)) * (0.4 + 0.6 * crack);
    const g = 0.3 + fine * 0.25 + big * 0.12;
    let c: RGB = [g * 0.95, g, g * 1.06];
    c = mixC(c, mulC([0.2, 0.32, 0.11], 0.6 + fine * 0.8), moss);
    c = mulC(c, 0.45 + 0.55 * crack);
    return { h: big * 0.5 + fine * 0.25 + crack * 0.5 - moss * 0.1, c, rough: mix(0.86, 0.97, moss), metal: 0 };
  },
  wood: (u, v) => {
    const n = fbm2(u * 24, v * 3, 24, 3, 4, 1);
    const rings = 0.5 + 0.5 * Math.sin((u * 10 + n * 2.2) * Math.PI * 2);
    const p = fract(u * 4);
    const gap = 1 - sstep(0, 0.035, Math.min(p, 1 - p));
    const fine = fbm2(u * 64, v * 8, 64, 8, 2, 5);
    const gray = sstep(0.45, 0.7, fbm2(u * 4, v * 4, 4, 4, 3, 9));
    let c = mixC([0.14, 0.08, 0.045], [0.34, 0.21, 0.12], rings * 0.7 + fine * 0.3);
    c = mixC(c, [0.3, 0.29, 0.27], gray * 0.35);
    c = mulC(c, 1 - gap * 0.8);
    return { h: rings * 0.25 + fine * 0.2 - gap * 0.6, c, rough: 0.82, metal: 0 };
  },
  iron: metalRecipe(0.15, [0.13, 0.13, 0.145], 0.5, 0.6),
  rustedIron: metalRecipe(1.0, [0.14, 0.13, 0.13], 0.55, 0.4),
  steel: metalRecipe(0.0, [0.62, 0.63, 0.67], 0.26, 1.0),
  soil: (u, v) => {
    const big = fbm2(u * 6, v * 6, 6, 6, 5, 11);
    const [f1] = voronoi2(u * 22, v * 22, 22, 22, 4);
    const peb = 1 - sstep(0.0, 0.28, f1);
    const wet = sstep(0.35, 0.6, fbm2(u * 3, v * 3, 3, 3, 3, 13));
    let c = mixC([0.16, 0.115, 0.075], [0.07, 0.055, 0.04], wet);
    c = mulC(c, 0.8 + big * 0.5);
    c = mixC(c, [0.28, 0.27, 0.25], peb * 0.5);
    return { h: big * 0.5 + peb * 0.4, c, rough: mix(0.96, 0.6, wet * 0.6), metal: 0 };
  },
  bark: (u, v) => {
    const w = fbm2(u * 8, v * 2, 8, 2, 4, 21);
    const ridge = 1 - Math.abs(fbm2(u * 10 + w * 1.5, v * 3, 10, 3, 3, 22) * 2 - 1);
    const fine = fbm2(u * 48, v * 12, 48, 12, 2, 23);
    const moss = sstep(0.55, 0.75, fbm2(u * 3, v * 3, 3, 3, 3, 24)) * (1 - ridge * 0.5);
    let c = mixC([0.05, 0.04, 0.035], [0.22, 0.17, 0.13], ridge * 0.8 + fine * 0.2);
    c = mixC(c, [0.1, 0.2, 0.07], moss * 0.8);
    return { h: ridge * 0.8 + fine * 0.15, c, rough: 0.93, metal: 0 };
  },
  leather: (u, v) => {
    const [f1, f2] = voronoi2(u * 40, v * 40, 40, 40, 31);
    const grain = clamp((f2 - f1) * 3);
    const n = fbm2(u * 8, v * 8, 8, 8, 3, 32);
    const c = mulC([0.22, 0.12, 0.07], 0.65 + n * 0.5 + grain * 0.25);
    return { h: grain * 0.4 + n * 0.2, c, rough: 0.7, metal: 0 };
  },
};

export class MaterialFactory {
  private static cache = new Map<MaterialName, THREE.Material>();
  private static anisotropy = 8;

  static setAnisotropy(a: number): void { this.anisotropy = a; }

  private static bake(recipe: Recipe, size: number, normalStrength: number) {
    const n = size * size;
    const albedo = new Uint8Array(n * 4), orm = new Uint8Array(n * 4), nrm = new Uint8Array(n * 4);
    const hs = new Float32Array(n);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const t = recipe((x + 0.5) / size, (y + 0.5) / size);
        const i = y * size + x, o = i * 4;
        hs[i] = t.h;
        albedo[o] = clamp(t.c[0]) * 255; albedo[o + 1] = clamp(t.c[1]) * 255;
        albedo[o + 2] = clamp(t.c[2]) * 255; albedo[o + 3] = 255;
        orm[o] = 255; orm[o + 1] = clamp(t.rough) * 255; orm[o + 2] = clamp(t.metal) * 255; orm[o + 3] = 255;
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xl = (x - 1 + size) % size, xr = (x + 1) % size, yu = (y - 1 + size) % size, yd = (y + 1) % size;
        const dx = (hs[y * size + xr] - hs[y * size + xl]) * normalStrength;
        const dy = (hs[yd * size + x] - hs[yu * size + x]) * normalStrength;
        const len = Math.hypot(dx, dy, 1);
        const o = (y * size + x) * 4;
        nrm[o] = ((-dx / len) * 0.5 + 0.5) * 255;
        nrm[o + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
        nrm[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        nrm[o + 3] = 255;
      }
    }
    const mk = (data: Uint8Array, srgb: boolean) => {
      const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = this.anisotropy;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    return { albedo: mk(albedo, true), normal: mk(nrm, false), orm: mk(orm, false) };
  }

  static get(name: MaterialName, size = 256): THREE.Material {
    const hit = this.cache.get(name);
    if (hit) return hit;
    let mat: THREE.Material;
    if (name === 'leaf') {
      mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    } else if (name === 'crystal') {
      const tex = this.bake((u, v) => {
        const [f1, f2] = voronoi2(u * 6, v * 6, 6, 6, 41);
        const facet = clamp((f2 - f1) * 4);
        const n = fbm2(u * 8, v * 8, 8, 8, 3, 42);
        return { h: facet * 0.6 + n * 0.2, c: mixC([0.18, 0.08, 0.4], [0.55, 0.3, 0.95], n * 0.8 + facet * 0.2),
                 rough: 0.12 + n * 0.12, metal: 0.1 };
      }, size, 3);
      mat = new THREE.MeshPhysicalMaterial({
        map: tex.albedo, normalMap: tex.normal, roughnessMap: tex.orm, metalnessMap: tex.orm,
        roughness: 1, metalness: 1, emissive: new THREE.Color(0x6a2fd0), emissiveMap: tex.albedo,
        emissiveIntensity: 1.6, clearcoat: 0.6, clearcoatRoughness: 0.15, flatShading: true,
      });
    } else {
      const strength = name === 'bark' || name === 'stone' ? 4.5 : name === 'soil' ? 3 : 2.5;
      const tex = this.bake(RECIPES[name], size, strength);
      mat = new THREE.MeshStandardMaterial({
        map: tex.albedo, normalMap: tex.normal, normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1,
      });
    }
    mat.name = name;
    this.cache.set(name, mat);
    return mat;
  }

  static dispose(): void {
    this.cache.forEach((m) => {
      const s = m as THREE.MeshStandardMaterial;
      s.map?.dispose(); s.normalMap?.dispose(); s.roughnessMap?.dispose(); m.dispose();
    });
    this.cache.clear();
  }
}