import { Group, type PerspectiveCamera, type WebGLRenderer } from 'three';
import type { CosmicQuality } from './cosmic-controls';
import { cosmicVolume } from './cosmic-volume';
import { cosmicField } from './infinity-background';

export function atmosphere(renderer: WebGLRenderer) {
  const volume = cosmicVolume(renderer);
  const field = cosmicField();
  const group = new Group().add(volume.mesh, field.group);

  return {
    group,
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      field.resize(width / height, ratio, mode);
      return volume.resize(width, height, ratio, mode);
    },
    update(t: number, p: number, x: number, y: number, entrance: number, camera: PerspectiveCamera, mode: CosmicQuality) {
      field.update(t, p, x, y, entrance);
      volume.update(t, p, x, y, entrance, camera, mode);
    },
    dispose() {
      field.dispose();
      volume.dispose();
    },
  };
}
