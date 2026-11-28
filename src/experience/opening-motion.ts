export function damp(current: number, target: number, seconds: number, response: number) {
  return current + (target - current) * -Math.expm1(-seconds / response);
}

export function followScroll(current: number, target: number, seconds: number) {
  const delta = target - current;
  if (Math.abs(delta) < .00007 || Math.abs(delta) > .017) return target;
  const next = damp(current, target, seconds, .032);
  const remaining = Math.min(.0028, Math.abs(target - next));
  return target - Math.sign(delta) * remaining;
}
