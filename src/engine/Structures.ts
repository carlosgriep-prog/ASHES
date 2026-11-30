
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GeometryBuilder } from './GeometryBuilder';
import { fbm3, mulberry32 } from './Noise';
import type { StructKind } from '../data/LootTables';

export const CHEST_LOCAL: Partial<Record<StructKind, { x: number; z: number; y: number }>> = {
  ruin: { x: -0.8, z: -2.0, y: 0 },
  camp: { x: 1.8, z: 0.9, y: 0 },
  shrine: { x: 0, z: 1.0, y: 0.3 },
  village: { x: 2.4, z: 0.4, y: 0 },
  castle: { x: -8, z: 5, y: 0 },
  tower: { x: 3.4, z: 0.8, y: 0 },
};

function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) {
    if (!["position", "normal", "uv", "color"].includes(k))
      out.deleteAttribute(k);
  }
  return out;
}

function tint(
  g: THREE.BufferGeometry,
  r: number,
  gr: number,
  b: number
): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gr;
    c[i * 3 + 2] = b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

function displace(
  g: THREE.BufferGeometry,
  freq: number,
  amp: number,
  seed: number
): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    p.setXYZ(
      i,
      x + (fbm3(x * freq, y * freq, z * freq, 3, seed) - 0.5) * amp,
      y + (fbm3(x * freq + 9.1, y * freq, z * freq, 3, seed + 1) - 0.5) * amp,
      z + (fbm3(x * freq, y * freq + 4.7, z * freq, 3, seed + 2) - 0.5) * amp
    );
  }
  g.computeVertexNormals();
  return g;
}

/** Baú de madeira com cintas de ferro. Usa cores por vértice (material com vertexColors). */
export function createChest(open: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new RoundedBoxGeometry(0.9, 0.5, 0.6, 3, 0.04);
  base.translate(0, 0.25, 0);
  parts.push(tint(prep(base), 1, 1, 1));

  const lid = new THREE.CylinderGeometry(
    0.3,
    0.3,
    0.9,
    12,
    1,
    false,
    0,
    Math.PI
  );
  lid.rotateZ(Math.PI / 2);
  if (open) {
    lid.translate(0, 0, 0.3);
    lid.rotateX(-1.9);
    lid.translate(0, 0.5, -0.3);
  } else lid.translate(0, 0.5, 0);
  parts.push(tint(prep(lid), 1, 1, 1));

  for (const x of [-0.27, 0.27]) {
    const band = new RoundedBoxGeometry(0.07, 0.52, 0.64, 2, 0.015);
    band.translate(x, 0.25, 0);
    parts.push(tint(prep(band), 0.28, 0.28, 0.32));
  }
  const lock = new RoundedBoxGeometry(0.12, 0.14, 0.05, 2, 0.01);
  lock.translate(0, 0.42, 0.31);
  parts.push(tint(prep(lock), 0.9, 0.7, 0.2));
  return mergeGeometries(parts)!;
}

/** Anel de pedras da fogueira. */
export function createCampStone(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rock = GeometryBuilder.createRock(40 + i, 2);
    rock.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * 0.85, 0.05, Math.sin(a) * 0.85),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a * 3, 0)),
        new THREE.Vector3(0.22, 0.2, 0.22)
      )
    );
    parts.push(prep(rock));
  }
  return mergeGeometries(parts)!;
}

/** Barraca (posição local -2.4, 0). */
export function createCampTent(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(1.5, 1.7, 4, 1, false);
  g.rotateY(Math.PI / 4);
  g.translate(-2.4, 0.85, 0);
  return prep(g);
}

export function createCampFire(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.2, 0.6, 6);
  g.translate(0, 0.3, 0);
  return prep(g);
}

/** Plataforma de pedra com pilares (um quebrado). */
export function createShrineStone(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const plat = new RoundedBoxGeometry(3.4, 0.3, 3.4, 4, 0.06);
  plat.translate(0, 0.15, 0);
  parts.push(prep(displace(plat, 2, 0.05, 7)));
  const heights = [1.6, 1.3, 1.7, 0.7];
  let i = 0;
  for (const sx of [-1.4, 1.4]) {
    for (const sz of [-1.4, 1.4]) {
      const h = heights[i++];
      const p = new RoundedBoxGeometry(0.42, h, 0.42, 3, 0.05);
      p.translate(sx, 0.3 + h / 2, sz);
      parts.push(prep(displace(p, 3, 0.05, 11 + i)));
    }
  }
  return mergeGeometries(parts)!;
}

export function createShrineCrystal(): THREE.BufferGeometry {
  const g = GeometryBuilder.createCrystalCluster(7);
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.3, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(0.8, 0.8, 0.8)
    )
  );
  return g;
}
