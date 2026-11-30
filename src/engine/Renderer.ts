import * as THREE from 'three';
import { bus } from '../core/EventBus';

/** Limite de resolução: 1.25 mantém boa nitidez com muito menos custo de GPU que 2.0. */
export const MAX_PIXEL_RATIO = 1.25;

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    r.setSize(window.innerWidth, window.innerHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);
    window.addEventListener('resize', this.onResize);
  }

  get maxAnisotropy(): number { return this.renderer.capabilities.getMaxAnisotropy(); }

  private onResize = () => {
    const width = window.innerWidth, height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height);
    bus.emit('renderer:resize', { width, height });
  };

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}