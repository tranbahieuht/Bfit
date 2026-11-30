import { ease } from './camera';
import { cosmicControls } from './cosmic-controls';

export function damp(current: number, target: number, seconds: number, response: number) {
  return current + (target - current) * -Math.expm1(-seconds / response);
}

export function followScroll(current: number, target: number, seconds: number, navigation = false) {
  const delta = target - current;
  const distance = Math.abs(delta);
  if (distance < .00004) return target;
  const response = navigation ? .035 : cosmicControls.cameraDamping;
  const speed = navigation ? 4.2 : cosmicControls.scrollSpeedLimit;
  // Integrate the speed-limited part first, then use an exponential as the camera approaches.
  const threshold = speed * response;
  const fastTime = Math.max(0, (distance - threshold) / speed);
  if (seconds <= fastTime) return current + Math.sign(delta) * speed * seconds;
  const remaining = Math.min(distance, threshold) * Math.exp(-(seconds-fastTime)/response);
  return remaining < .00004 ? target : target - Math.sign(delta)*remaining;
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
