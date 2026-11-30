import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { bus } from '../core/EventBus';
import { MAX_PIXEL_RATIO } from './Renderer';

/** RenderPass -> Bloom (meia resolução) -> OutputPass (ACESFilmic + sRGB). */
export class PostProcessing {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.45, 0.65, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.bloom.setSize((size.x * pr) / 2, (size.y * pr) / 2);

    bus.on('renderer:resize', ({ width, height }) => {
      const p = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
      this.composer.setPixelRatio(p);
      this.composer.setSize(width, height);
      this.bloom.setSize((width * p) / 2, (height * p) / 2);
    });
  }

  render(dt: number): void { this.composer.render(dt); }
}