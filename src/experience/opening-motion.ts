import { ease } from './camera';
import { cosmicControls } from './cosmic-controls';

export function damp(current: number, target: number, seconds: number, response: number) {
  return current + (target - current) * -Math.expm1(-seconds / response);
}

export function followScroll(current: number, target: number, seconds: number) {
  const delta = target - current;
  if (Math.abs(delta) < .00007 || Math.abs(delta) > .035) return target;
  const next = damp(current, target, seconds, cosmicControls.cameraDamping);
  const remaining = Math.min(cosmicControls.scrollSensitivity, Math.abs(target - next));
  return target - Math.sign(delta) * remaining;
}
export const apertureAt = (progress: number) => ease(.033, .065, progress);

export function openingPose(progress: number) {
  const entrance = 1 - ease(.018, .053, progress);
  const aperture = apertureAt(progress);
  return {
    aperture,
    crownYaw: -.12 * aperture,
    heelPitch: .23 * aperture,
    heelOffset: [.025 * aperture, -.083 * aperture, -.17 * aperture] as const,
    restPitch: -.011 * entrance,
    restYaw: -.014 * entrance,
  };
}
