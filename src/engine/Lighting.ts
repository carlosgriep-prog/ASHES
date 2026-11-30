

import * as THREE from 'three';
import { bus } from '../core/EventBus';

/** Tocha com flicker multi-frequência. */
export class TorchLight {
  readonly light: THREE.PointLight;
  private seed = Math.random() * 100;
  constructor(position: THREE.Vector3, private base = 28, color = 0xff7a2a, distance = 16) {
    this.light = new THREE.PointLight(color, base, distance, 2);
    this.light.position.copy(position);
  }
  update(t: number): void {
    const s = this.seed;
    const f = 1 + 0.16 * Math.sin(t * 17 + s) + 0.1 * Math.sin(t * 31.7 + s * 2) + 0.07 * Math.sin(t * 7.3 + s * 3) + (Math.random() - 0.5) * 0.06;
    this.light.intensity = this.base * f;
  }
}

const DAY_FOG = new THREE.Color(0x3a4648), NIGHT_FOG = new THREE.Color(0x03050a), DUSK_FOG = new THREE.Color(0x3d2a22);

export class Lighting {
  readonly sun = new THREE.DirectionalLight(0xffe2b0, 3);
  readonly moon = new THREE.DirectionalLight(0x6f8cff, 0.4);
  readonly hemi = new THREE.HemisphereLight(0x8fa0a8, 0x1a1510, 0.4);
  readonly fog = new THREE.FogExp2(DAY_FOG.getHex(), 0.016);
  private target = new THREE.Vector3();
  private torches: TorchLight[] = [];
  timeOfDay = 0.33; // 0..1 (0.25 nascer, 0.5 meio-dia, 0.75 pôr do sol)

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    scene.fog = this.fog;
    scene.background = new THREE.Color(DAY_FOG);

    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(this.buildEnvScene(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pm.dispose();

    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    const c = sh.camera;
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 220;
    sh.bias = -0.0004; sh.normalBias = 0.04;
    this.sun.castShadow = true;

    scene.add(this.sun, this.sun.target, this.moon, this.moon.target, this.hemi);
    this.setTimeOfDay(this.timeOfDay);
  }

  /** Cena de ambiente procedural sombria para reflexos PBR em metais. */
  private buildEnvScene(): THREE.Scene {
    const s = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vP; void main(){
          vec3 zen = vec3(0.05,0.08,0.13), hor = vec3(0.34,0.36,0.36), gnd = vec3(0.025,0.02,0.015);
          float h = vP.y;
          vec3 c = h > 0. ? mix(hor, zen, pow(h, 0.55)) : mix(hor*0.4, gnd, pow(-h, 0.4));
          gl_FragColor = vec4(c, 1.); }`,
      }));
    s.add(sky);
    const panel = (color: number, intensity: number, w: number, h: number, pos: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
    };
    panel(0xffd9a0, 14, 14, 8, [-28, 22, 16]);  // sol baixo
    panel(0x7f9cff, 3, 20, 5, [26, 14, -22]);   // luz fria de contra
    panel(0xff6a2a, 2, 10, 4, [0, 4, 30]);      // brasas distantes
    return s;
  }

  addTorch(t: TorchLight): void { this.torches.push(t); this.scene.add(t.light); }

  follow(pos: THREE.Vector3): void { this.target.copy(pos); }

  setTimeOfDay(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
    const a = (this.timeOfDay - 0.25) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.35).normalize();
    const elev = dir.y;
    const day = THREE.MathUtils.smoothstep(elev, -0.05, 0.35);
    const dusk = 1 - Math.min(1, Math.abs(elev) / 0.3);

    this.sun.position.copy(this.target).addScaledVector(dir, 90);
    this.sun.target.position.copy(this.target);
    this.sun.intensity = Math.max(0, elev) * 3.2;
    this.sun.color.setHSL(0.09 - 0.03 * dusk, 0.6 + 0.3 * dusk, 0.62 - 0.12 * dusk);

    this.moon.position.copy(this.target).addScaledVector(dir, -90);
    this.moon.target.position.copy(this.target);
    this.moon.intensity = Math.max(0, -elev) * 0.55;

    this.hemi.intensity = 0.07 + 0.38 * day;
    const fogC = NIGHT_FOG.clone().lerp(DAY_FOG, day).lerp(DUSK_FOG, dusk * 0.5);
    this.fog.color.copy(fogC);
    (this.scene.background as THREE.Color).copy(fogC);
    this.fog.density = 0.02 + 0.012 * (1 - day);
    this.scene.environmentIntensity = 0.12 + 0.5 * day;

    bus.emit('time:changed', { timeOfDay: this.timeOfDay, sunElevation: elev });
  }

  update(elapsed: number): void {
    for (const t of this.torches) t.update(elapsed);
  }
}