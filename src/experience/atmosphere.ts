import { Group, type PerspectiveCamera, type WebGLRenderer } from 'three';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';
import { cosmicVolume } from './cosmic-volume';
import { cosmicField } from './infinity-background';
import type { Spectrum } from './spectrum';

export function atmosphere(renderer: WebGLRenderer, spectrum: Spectrum) {
  const volume = cosmicVolume(renderer, spectrum);
  const field = cosmicField(spectrum);
  const group = new Group().add(volume.mesh, field.group);

  return {
    group,
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      field.resize(width / height, ratio, mode);
      return volume.resize(width, height, ratio, mode);
    },
    update(t: number, p: number, x: number, y: number, entrance: number, camera: PerspectiveCamera, mode: CosmicQuality, density: number) {
      field.update(t * cosmicControls.motionIntensity, p, x, y, entrance);
      volume.update(t, p, x, y, entrance, camera, mode, density);
    },
    dispose() {
      field.dispose();
      volume.dispose();
    },
  };
}
