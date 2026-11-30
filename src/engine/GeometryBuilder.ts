import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fbm3, mulberry32 } from './Noise';
import { MaterialFactory } from './MaterialFactory';

const V3 = THREE.Vector3;

/** Garante atributos position/normal/uv e remove índices para permitir merge. */
function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(k)) out.deleteAttribute(k);
  }
  return out;
}

/** Tubo orgânico ao longo de uma curva, com transporte paralelo de frames, torção e irregularidade. */
function tube(pts: THREE.Vector3[], radii: number[], radial: number, twist: number, bump: number, seed: number) {
  const n = pts.length;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let normal = new V3(1, 0, 0);
  let len = 0;
  for (let i = 0; i < n; i++) {
    const t = pts[Math.min(i + 1, n - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    if (i === 0) normal = Math.abs(t.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 0, 1);
    normal.sub(t.clone().multiplyScalar(normal.dot(t))).normalize();
    const bin = new V3().crossVectors(t, normal);
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= radial; j++) {
      const a0 = (j / radial) * Math.PI * 2;
      const a = a0 + (twist * i) / (n - 1);
      const r = radii[i] * (1 + bump * (fbm3(Math.cos(a0) * 1.3, Math.sin(a0) * 1.3, i * 0.45, 3, seed) - 0.5) * 2);
      const c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(pts[i].x + normal.x * c + bin.x * s, pts[i].y + normal.y * c + bin.y * s, pts[i].z + normal.z * c + bin.z * s);
      uv.push((j / radial) * 2, len * 0.35);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return prep(g);
}

/** Deslocamento consistente por posição (não abre costuras em vértices duplicados). */
function displace(g: THREE.BufferGeometry, freq: number, amp: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i,
      x + (fbm3(x * freq, y * freq, z * freq, 3, seed) - 0.5) * amp,
      y + (fbm3(x * freq + 9.1, y * freq, z * freq, 3, seed + 1) - 0.5) * amp,
      z + (fbm3(x * freq, y * freq + 4.7, z * freq, 3, seed + 2) - 0.5) * amp);
  }
  g.computeVertexNormals();
  return g;
}

export interface TreeGeometry { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; }

export class GeometryBuilder {
  /** Árvore retorcida de floresta sombria: tronco com contrafortes, raízes, galhos ramificados e copa densa. */
  static createTwistedTree(seed = 1, height = 9, quality: 'high' | 'low' = 'high'): TreeGeometry {
    const rng = mulberry32(seed * 7919);
    const wood: THREE.BufferGeometry[] = [];
    const tips: THREE.Vector3[] = [];
    const N = 14;
    const pts: THREE.Vector3[] = [], radii: number[] = [];
    const lean = new THREE.Vector2(rng() - 0.5, rng() - 0.5).multiplyScalar(2.2);
    const sw = rng() * 6;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      pts.push(new V3(
        Math.sin(t * 4.5 + sw) * 0.55 * t + lean.x * t * t,
        t * height,
        Math.cos(t * 4.1 + sw) * 0.55 * t + lean.y * t * t));
      radii.push(0.5 * (1 - t * 0.78) * (1 + 0.9 * Math.pow(1 - t, 6)));
    }
    wood.push(tube(pts, radii, 12, 2.6, 0.2, seed));

    // Raízes expostas
    const roots = 5 + Math.floor(rng() * 3);
    for (let k = 0; k < roots; k++) {
      const a = (k / roots) * Math.PI * 2 + rng() * 0.6, L = 1.4 + rng() * 1.5;
      const rp: THREE.Vector3[] = [], rr: number[] = [];
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const w = (rng() - 0.5) * 0.25;
        rp.push(new V3(Math.cos(a + w) * L * t, 0.7 * Math.pow(1 - t, 2) - 0.2 * t, Math.sin(a + w) * L * t));
        rr.push(0.3 * (1 - t * 0.88) + 0.02);
      }
      wood.push(tube(rp, rr, 7, 0.5, 0.25, seed + k));
    }

    // Galhos recursivos
    const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
      const bp: THREE.Vector3[] = [], br: number[] = [];
      const cur = start.clone(), d = dir.clone().normalize();
      const segs = 6;
      for (let s = 0; s <= segs; s++) {
        bp.push(cur.clone()); br.push(Math.max(0.02, r * (1 - (s / segs) * 0.85)));
        d.add(new V3(rng() - 0.5, (rng() - 0.5) * 0.4 - 0.02, rng() - 0.5).multiplyScalar(0.45)).normalize();
        cur.addScaledVector(d, len / segs);
      }
      wood.push(tube(bp, br, 6, 0.8, 0.18, Math.floor(rng() * 999)));
      if (depth > 0) {
        const subs = 2 + Math.floor(rng() * 2);
        for (let k = 0; k < subs; k++) {
          const i = 2 + Math.floor(rng() * 3);
          const sd = new V3(rng() - 0.5, 0.35 + rng() * 0.5, rng() - 0.5);
          branch(bp[i], sd, len * 0.6, br[i] * 0.7, depth - 1);
        }
      } else tips.push(bp[bp.length - 1]);
    };
    const nb = 6 + Math.floor(rng() * 3);
    for (let k = 0; k < nb; k++) {
      const t = 0.42 + (k / nb) * 0.5;
      const start = pts[Math.floor(t * (N - 1))];
      const ph = rng() * Math.PI * 2;
      branch(start, new V3(Math.cos(ph), 0.45 + rng() * 0.5, Math.sin(ph)), (2.2 + rng() * 2.2) * (1.15 - t * 0.5), 0.17 * (1 - t * 0.6), 1);
    }
    tips.push(pts[N - 1].clone());

    // Copa: blobs deformados com cores variadas e normais esféricas suaves
    const leaves: THREE.BufferGeometry[] = [];
    const detail = quality === 'high' ? 2 : 1;
    const perTip = quality === 'high' ? 2 : 1;
    const palette = [new THREE.Color(0x1d3a1e), new THREE.Color(0x2a4a22), new THREE.Color(0x3a4a1c), new THREE.Color(0x4d3a1a)];
    for (const tip of tips) {
      for (let b = 0; b < perTip; b++) {
        const R = 1.0 + rng() * 0.9;
        const g = new THREE.IcosahedronGeometry(R, detail);
        const p = g.attributes.position as THREE.BufferAttribute;
        const nrm = new Float32Array(p.count * 3), col = new Float32Array(p.count * 3);
        const center = tip.clone().add(new V3((rng() - 0.5) * 1.2, (rng() - 0.3) * 0.8, (rng() - 0.5) * 1.2));
        const base = palette[Math.floor(rng() * palette.length)];
        const v = new V3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          const dir = v.clone().normalize();
          const k = 0.7 + fbm3(v.x * 1.6 + tip.x, v.y * 1.6, v.z * 1.6 + tip.z, 3, seed) * 0.8;
          v.set(dir.x * R * k * 1.15, dir.y * R * k * 0.72, dir.z * R * k * 1.15).add(center);
          p.setXYZ(i, v.x, v.y, v.z);
          nrm[i * 3] = dir.x; nrm[i * 3 + 1] = dir.y * 0.6 + 0.4; nrm[i * 3 + 2] = dir.z;
          const shade = 0.55 + 0.6 * (dir.y * 0.5 + 0.5) * k;
          col[i * 3] = base.r * shade; col[i * 3 + 1] = base.g * shade; col[i * 3 + 2] = base.b * shade;
        }
        g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        leaves.push(prep(g));
      }
    }
    return { wood: mergeGeometries(wood)!, leaves: mergeGeometries(leaves)! };
  }

  /** Rocha irregular esculpida com ruído 3D (malha soldada, normais suaves). */
  static createRock(seed = 1, detail = 5): THREE.BufferGeometry {
    const rng = mulberry32(seed * 104729);
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position as THREE.BufferAttribute;
    const sx = 0.9 + rng() * 0.7, sy = 0.5 + rng() * 0.4, sz = 0.9 + rng() * 0.7;
    const uv = new Float32Array(p.count * 2);
    const v = new V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const big = fbm3(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4, 3, seed);
      const ridged = 1 - Math.abs(fbm3(v.x * 3.5, v.y * 3.5 + seed, v.z * 3.5, 3, seed + 5) * 2 - 1);
      const r = 0.72 + big * 0.55 + ridged * 0.18;
      v.multiplyScalar(r);
      v.set(v.x * sx, Math.max(v.y * sy, -0.25), v.z * sz);
      p.setXYZ(i, v.x, v.y, v.z);
      uv[i * 2] = v.x * 0.8 + v.z * 0.4; uv[i * 2 + 1] = v.y * 0.8 + v.z * 0.4;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  /** Arco de ruína: pilares de blocos arredondados, aduelas e peças caídas. */
  static createRuinArch(seed = 1): THREE.BufferGeometry {
    const rng = mulberry32(seed * 1299709);
    const parts: THREE.BufferGeometry[] = [];
    const add = (w: number, h: number, d: number, m: THREE.Matrix4) => {
      const g = new RoundedBoxGeometry(w, h, d, 3, 0.07);
      g.applyMatrix4(m);
      displace(g, 2.5, 0.07, Math.floor(rng() * 500));
      parts.push(prep(g));
    };
    const R = 2.1;
    for (const side of [-1, 1]) {
      const courses = side < 0 ? 6 : 4 + Math.floor(rng() * 2);
      for (let c = 0; c < courses; c++) {
        const m = new THREE.Matrix4().compose(
          new V3(side * R + (rng() - 0.5) * 0.08, 0.3 + c * 0.6, (rng() - 0.5) * 0.08),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.04)),
          new V3(1, 1, 1));
        add(0.75 + rng() * 0.1, 0.56, 0.8, m);
      }
    }
    const blocks = 11;
    for (let i = 0; i < blocks; i++) {
      if (i > 6 && i < 9) continue; // vão quebrado
      const a = Math.PI * ((i + 0.5) / blocks);
      const x = Math.cos(a) * R, y = 3.55 + Math.sin(a) * R * 0.9;
      const m = new THREE.Matrix4().compose(
        new V3(-x, y, 0),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - a)),
        new V3(1, 1, 1));
      add(0.55, 0.62, 0.8, m);
    }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().compose(
        new V3(1 + rng() * 2.5, 0.25, 1 + rng() * 1.8),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 0.6, rng() * 3, rng() * 0.6)),
        new V3(1, 1, 1));
      add(0.5 + rng() * 0.4, 0.4 + rng() * 0.2, 0.6, m);
    }
    return mergeGeometries(parts)!;
  }

  /** Aglomerado de cristais arcanos hexagonais. */
  static createCrystalCluster(seed = 1): THREE.BufferGeometry {
    const rng = mulberry32(seed * 15485863);
    const parts: THREE.BufferGeometry[] = [];
    const count = 7 + Math.floor(rng() * 4);
    for (let i = 0; i < count; i++) {
      const h = 0.6 + rng() * 1.5, r = 0.1 + rng() * 0.14;
      const g = new THREE.CylinderGeometry(0.01, r, h, 6, 1);
      g.translate(0, h / 2, 0);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 1.1, rng() * 6.28, (rng() - 0.5) * 1.1));
      g.applyMatrix4(new THREE.Matrix4().compose(new V3((rng() - 0.5) * 0.5, -0.05, (rng() - 0.5) * 0.5), q, new V3(1, 1, 1)));
      parts.push(prep(g));
    }
    const m = mergeGeometries(parts)!;
    m.computeVertexNormals();
    return m;
  }

  /** Espada longa: lâmina chanfrada, guarda curva, empunhadura encordoada e pomo facetado. Aponta para +Y. */
  static createSword(): THREE.Group {
    const grp = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-0.04, 0); s.lineTo(-0.038, 0.7); s.lineTo(0, 0.88); s.lineTo(0.038, 0.7); s.lineTo(0.04, 0); s.closePath();
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.009, bevelSegments: 2, steps: 1 });
    blade.translate(0, 0, -0.005);
    const guardG = new RoundedBoxGeometry(0.32, 0.035, 0.05, 3, 0.014);
    const gp = guardG.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, gp.getY(i) + Math.pow(Math.abs(gp.getX(i)), 2) * 5);
    guardG.computeVertexNormals();
    const gripPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) gripPts.push(new THREE.Vector2(0.016 + (i % 2) * 0.003, -0.02 - (i / 24) * 0.22));
    const grip = new THREE.LatheGeometry(gripPts, 10);
    const pommel = new THREE.LatheGeometry([
      new THREE.Vector2(0.001, -0.24), new THREE.Vector2(0.03, -0.25), new THREE.Vector2(0.042, -0.272),
      new THREE.Vector2(0.03, -0.295), new THREE.Vector2(0.001, -0.305)], 8);
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh);
    };
    add(blade, MaterialFactory.get('steel'));
    add(guardG, MaterialFactory.get('iron'));
    add(grip, MaterialFactory.get('leather'));
    add(pommel, MaterialFactory.get('iron'));
    return grp;
  }

  /** Martelo de guerra: cabeça esculpida, espigão traseiro, cabo de madeira com aros de ferro. Aponta para +Y. */
  static createWarHammer(): THREE.Group {
    const grp = new THREE.Group();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
      const mesh = new THREE.Mesh(g, m); mesh.position.y = y; mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh);
      return mesh;
    };
    const shaft = new THREE.CylinderGeometry(0.022, 0.027, 1.2, 10, 8);
    displace(shaft, 4, 0.01, 3);
    add(shaft, MaterialFactory.get('wood'), 0.6);
    const head = new RoundedBoxGeometry(0.24, 0.17, 0.17, 4, 0.03);
    displace(head, 6, 0.012, 8);
    add(head, MaterialFactory.get('rustedIron'), 1.12);
    const spike = new THREE.ConeGeometry(0.045, 0.22, 8);
    spike.rotateZ(Math.PI / 2); spike.translate(-0.23, 1.12, 0);
    add(spike, MaterialFactory.get('iron'));
    for (const y of [1.0, 0.2, 0.0]) {
      const ring = new THREE.TorusGeometry(0.03, 0.01, 6, 14); ring.rotateX(Math.PI / 2);
      add(ring, MaterialFactory.get('iron'), y);
    }
    const cap = new THREE.ConeGeometry(0.03, 0.12, 6); cap.translate(0, 1.26, 0);
    add(cap, MaterialFactory.get('iron'));
    return grp;
  }

  /** Escudo redondo: tábuas de madeira, aro de ferro, umbo central e rebites. Face aponta para +Z. */
  static createShield(): THREE.Group {
    const grp = new THREE.Group();
    const R = 0.42;
    const face = new THREE.LatheGeometry([
      new THREE.Vector2(0.001, 0.075), new THREE.Vector2(0.1, 0.07), new THREE.Vector2(0.22, 0.052),
      new THREE.Vector2(0.33, 0.028), new THREE.Vector2(R, 0.0)], 40);
    face.rotateX(Math.PI / 2);
    const faceMat = (MaterialFactory.get('wood') as THREE.MeshStandardMaterial).clone();
    faceMat.side = THREE.DoubleSide;
    const rim = new THREE.TorusGeometry(R, 0.024, 10, 48);
    const boss = new THREE.LatheGeometry([
      new THREE.Vector2(0.001, 0.15), new THREE.Vector2(0.05, 0.135), new THREE.Vector2(0.085, 0.1),
      new THREE.Vector2(0.095, 0.075), new THREE.Vector2(0.001, 0.075)], 12);
    boss.rotateX(Math.PI / 2);
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh;
    };
    add(face, faceMat);
    add(rim, MaterialFactory.get('iron'));
    add(boss, MaterialFactory.get('steel'));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = new THREE.IcosahedronGeometry(0.017, 1);
      r.translate(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.03);
      add(r, MaterialFactory.get('steel'));
    }
    return grp;
  }
}