import { Group, type PerspectiveCamera } from 'three';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';
import { cosmicVolume } from './cosmic-volume';
import { cosmicField } from './infinity-background';
import { atmosphericBanks } from './atmospheric-banks';
import type { Spectrum } from './spectrum';

export function atmosphere(spectrum: Spectrum, invalidate: () => void) {
  const volume = cosmicVolume(spectrum, invalidate);
  const field = cosmicField(spectrum);
  const banks = atmosphericBanks(spectrum);
  const group = new Group().add(volume.mesh, field.group, banks.group);

  return {
    group,
    sky: volume,
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      field.resize(ratio, mode);
      banks.resize(mode);
      return volume.resize(width, height, ratio, mode);
    },
    update(t: number, p: number, x: number, y: number, entrance: number, camera: PerspectiveCamera, density: number) {
      field.update(t * cosmicControls.motionIntensity, p, x, y, entrance);
      banks.update(t * cosmicControls.motionIntensity, p, entrance);
      volume.update(t, p, x, y, camera, density);
    },
    dispose() {
      field.dispose();
      banks.dispose();
      volume.dispose();
    },
  };
}
