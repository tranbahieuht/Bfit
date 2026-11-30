import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { spline, v } from './geometry';

type Point = [number, number, number];
type Key = [progress: number, eye: Point, target: Point, field: number];

// These keyframes share the normalized chapter ranges in components/content.ts.
const keys: Key[] = [
  [0,    [.014,-.41,10.55], [.014,-.41,0], 26],
  [.025, [-.14,-.29,8.61], [.035,-.30,0], 28],
  [.050, [.10,.27,2.14], [.53,.36,-.53], 35],
  [.063, [.51,.46,.53], [.53,.25,-2.56], 46],
  [.075, [.49,.32,-1.70], [.43,.06,-5.26], 45],
  [.090, [.32,.19,-3.29], [1.08,.03,-8.06], 47],
  [.10,  [.41,.17,-4.59], [1.97,-.41,-9.75], 53],
  [.135, [.33,.03,-7.34], [1.35,-.15,-12.82], 50],
  [.178, [.78,.26,-9.78], [1.29,-.02,-15.49], 51],
  [.201, [.41,.34,-11.17], [1.14,.07,-17.27], 51],
  [.251, [1.19,.10,-14.65], [.58,.03,-21], 52],
  [.28,  [1.03,.10,-20.14], [.05,.05,-27.8], 51],
  [.343, [.75,.13,-25], [-.49,.18,-31.4], 51],
  [.401, [1.49,.01,-33.45], [-.35,.10,-41.5], 50],
  [.44,  [.92,.44,-39.6], [.94,.12,-45.4], 53],
  [.485, [1.18,.24,-41.35], [1.23,.18,-45.7], 49],
  [.523, [2.84,.87,-43.16], [1.52,.23,-45.8], 51],
  [.55,  [3.58,.39,-44.86], [1.58,-.10,-46.4], 54],
  [.575, [2.71,-.42,-46.78], [1.2,0,-52.8], 54],
  [.60,  [1.23,-.63,-51.92], [.98,.01,-58.45], 46],
  [.65,  [.15,-.18,-53.98], [.98,.07,-58.6], 43],
  [.708, [-.63,.41,-55.3], [.85,.08,-59.9], 48],
  [.728, [-.57,.52,-59.27], [.96,.11,-65.2], 50],
  [.74,  [.32,.33,-61.8], [1.13,.10,-70.5], 50],
  [.809, [.47,-.38,-69.57], [1.51,.04,-79.2], 52],
  [.862, [.07,.18,-77.35], [1.04,.12,-90.05], 47],
  [.88,  [1.09,.12,-85.63], [1.46,.03,-91.08], 48],
  [.888, [1.41,.22,-86.94], [1.47,.03,-91.2], 45],
  [.907, [.25,.06,-84.20], [.17,.03,-91.2], 39],
  [.928, [.16,.05,-83.78], [.14,.03,-91.2], 38],
  [.954, [.14,.04,-83.35], [.13,.03,-91.2], 38],
  [1,    [.16,.04,-82.54], [.14,.03,-91.2], 38],
];

const eye = spline(...keys.map(([, point]) => v(...point)));
const targets = spline(...keys.map(([, , point]) => v(...point)));
const samples = 44;
const shotLengths = keys.slice(1).map((_, shot) => {
  const table = new Float64Array(samples + 1);
  let point = eye.getPoint(shot / (keys.length - 1));
  for(let i=1;i<=samples;i++){
    const next=eye.getPoint((shot+i/samples)/(keys.length-1));
    table[i]=table[i-1]+point.distanceTo(next);
    point=next;
  }
  return table;
});
const shotRates=shotLengths.map((table,i)=>table[samples]/(keys[i+1][0]-keys[i][0]));
const sharedRates = keys.map((_, i) => {
  const before = shotRates[Math.max(0,i-1)];
  const after = shotRates[Math.min(i,shotRates.length-1)];
  return Math.min(2*before*after/(before+after),1.5*Math.min(before,after));
});
const lensRates = keys.slice(1).map((key, i) => (key[3] - keys[i][3]) / (key[0] - keys[i][0]));
const lensTangents = keys.map((_, i) => {
  const before = lensRates[i - 1] ?? 0, after = lensRates[i] ?? 0;
  return before * after > 0 ? 2 * before * after / (before + after) : 0;
});
function atDistance(shot:number,u:number){
  const table=shotLengths[shot];
  const rate=shotRates[shot];
  const left=sharedRates[shot]/rate;
  const right=sharedRates[shot+1]/rate;
  const distance=(u*u*(3-2*u)+u*(1-u)*(left*(1-u)-right*u))*table[samples];
  let interval=0, high=samples;
  while(high-interval>1) {
    const middle=(interval+high) >> 1;
    if (table[middle]<=distance) interval=middle;
    else high=middle;
  }
  return (interval+(distance-table[interval])/(table[interval+1]-table[interval]))/samples;
}
const target = new Vector3();
const neutral = new Matrix4();
const overshoot = new Quaternion();
const view = new Quaternion();
const up = v(0, 1, 0);
const mix = (a: number, b: number, factor: number) => a + (b - a) * factor;
export const ease = (a: number, b: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function heroFraming(aspect: number) {
  const [, eye, , fov] = keys[0];
  const portrait = aspect < .88;
  const slope = Math.tan(fov * Math.PI / 360);
  const extra = portrait ? Math.max(0, 2.08 / (slope * Math.max(aspect, .33)) - eye[2]) : 0;
  const lift = portrait ? -.56 : 0;
  return { distance: eye[2] + extra, extra, slope, centerY: eye[1] + lift, lift };
}

export function openingFrame(aspect: number, height: number) {
  // The silhouette and the static composition in opening.css use the same frame.
  if (aspect >= 1.25 && aspect * height >= 900) {
    return { x: .665, y: .484, width: Math.min(.845, Math.max(.61, 1.22-214/height)) };
  }
  return { x: .514, y: .405, width: Math.min(.94*aspect, Math.min(.86, Math.max(.64, 1.4-255/height))) };
}

export function placeCamera(
  camera: PerspectiveCamera, progress: number, driftX: number, driftY: number, narrow: boolean, sculpture = false,
  viewportHeight?: number,
) {
  let i = 0;
  while (i < keys.length - 2 && progress > keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const duration = b[0] - a[0];
  const u = Math.max(0, Math.min(1, (progress - a[0]) / duration));
  // Match the rate at each shared key even when the neighboring scroll intervals differ.
  const previous = i > 0 ? a[0] - keys[i - 1][0] : duration;
  const following = i < keys.length - 2 ? keys[i + 2][0] - b[0] : duration;
  const enterSpeed = 2 * duration / (previous + duration);
  const exitSpeed = 2 * duration / (following + duration);
  const forward = u * u * (3 - 2 * u) + u * (1 - u) ** 2 * enterSpeed - u * u * (1 - u) * exitSpeed;
  const travel=mix(forward,atDistance(i,u),ease(.110,.191,progress));
  const path = (i + travel) / (keys.length - 1);
  eye.getPoint(path, camera.position);
  targets.getPoint(path, target);
  const atOrigin = 1 - ease(.020, .065, progress);
  const atReturn = ease(.888, .912, progress);
  const corePortrait = ease(.567, .623, progress) * (1 - ease(.700, .747, progress));
  const loopPortrait = ease(.800, .835, progress) * (1 - ease(.853, .885, progress));
  const timePortrait = narrow ? ease(.418,.463,progress) * (1 - ease(.507,.559,progress)) : 0;
  const timeReveal = ease(.425,.466,progress) * (1 - ease(.494,.538,progress));
  const mindReveal = ease(.297,.337,progress) * (1 - ease(.363,.399,progress));
  const framing = Math.max(atOrigin, atReturn);
  camera.position.x += driftX * (framing*.095+corePortrait*.063);
  camera.position.y += driftY * (framing*.062+corePortrait*.042);
  camera.position.z += (narrow ? .92 : 3.35) * timeReveal + (narrow ? .92 : .72)*mindReveal;
  if (!narrow) camera.position.x -= .72*timeReveal;
  camera.position.y += .23*timeReveal + .09*mindReveal;
  target.x += (narrow ? -.10 : -.69)*timeReveal + (narrow ? -.86 : .32)*mindReveal;
  target.y += .17*timeReveal;

  const breathingRoom = sculpture ? ease(.071, .101, progress) * (1 - ease(.238, .278, progress)) : 0;
  if (sculpture) {
    // Keep the macro camera untouched until it passes the Cycles photo range.
    const sideView = ease(.077, .100, progress) * (1 - ease(.119, .162, progress));
    const clearance = ease(.257, .263, progress) * (1 - ease(.271, .278, progress));
    camera.position.x -= (narrow ? 2.25 : 2.95) * breathingRoom + (narrow ? .86 : 1.18) * sideView;
    camera.position.y += (narrow ? .42 : .66) * breathingRoom;
    camera.position.z += (narrow ? .95 : .55) * breathingRoom;
    target.x -= (narrow ? .75 : .37) * breathingRoom;
    target.y -= (narrow ? .80 : .11) * breathingRoom;
    target.z += (narrow ? 1.74 : 2.25) * breathingRoom + (narrow ? 1.35 : 1.72) * sideView;
    if (!narrow) camera.position.y += .11 * clearance;
  } else {
    const firstCoil = ease(.090, .099, progress) * (1 - ease(.115, .130, progress));
    const secondCoil = ease(.155, .173, progress) * (1 - ease(.193, .209, progress));
    const thirdCoil = ease(.228, .243, progress) * (1 - ease(.267, .282, progress));
    const exitCoil = ease(.269, .276, progress) * (1 - ease(.281, .293, progress));
    camera.position.x += -.02 * firstCoil - .30 * secondCoil + .175 * thirdCoil - .26 * exitCoil;
    camera.position.y += .62 * firstCoil + .34 * secondCoil - .145 * thirdCoil;
  }

  if (narrow) {
    const portraitFrame = heroFraming(camera.aspect);
    const portraitX = 1.52 * atReturn;
    const liftCore = ease(.583,.611,progress) * (1 - ease(.668,.711,progress));
    const clearingNerves = ease(.363, .394, progress) * (1 - ease(.441, .464, progress));
    const clearingLoop = ease(.534, .550, progress) * (1 - ease(.576, .607, progress));
    const interiorShift = .42 * ease(.111,.170,progress) * (1 - Math.max(clearingNerves, clearingLoop));
    const portraitY = portraitFrame.lift * atOrigin - 1.63 * atReturn - (1 - framing) * interiorShift;
    const followCoil = ease(.116, .148, progress) * (1 - ease(.282, .313, progress));
    camera.position.x += portraitX;
    camera.position.y += portraitY + interiorShift * followCoil;
    camera.position.z += atOrigin * portraitFrame.extra + atReturn * 4.63 + 5.95 * timePortrait + 1.34 * corePortrait;
    target.x += portraitX + .52 * timePortrait;
    target.x -= .12 * corePortrait;
    target.y += portraitY - .90 * liftCore - .89 * timePortrait - .15*mindReveal;
    if (!sculpture) target.x -= .35 * ease(.081,.101,progress) * (1 - ease(.123,.154,progress));
  }
  camera.position.z += (narrow ? 4.1 : .37) * loopPortrait;
  target.y = mix(target.y, .34, loopPortrait * (narrow ? .75 : .53));
  target.x = mix(target.x, 1.20, loopPortrait * (narrow ? .73 : .27));
  const lens = mix(a[3], b[3], ease(0, 1, u)) + ease(.075, .115, progress) * duration * u * (1 - u)
    * ((1 - u) * lensTangents[i] - u * lensTangents[i + 1]);
  let fov = lens + (narrow ? 4 * (1 - atOrigin) : 0)
    + (narrow ? 3 : 1.5) * breathingRoom + (narrow ? 29 : 14) * corePortrait + 16 * timePortrait;
  if (viewportHeight && progress < .043) {
    const frame = openingFrame(camera.aspect, viewportHeight);
    const rest = heroFraming(camera.aspect);
    const weight = 1 - ease(.012, .043, progress);
    const halfHeight = 3.60 / (2 * frame.width);
    const restingFov = 2 * Math.atan(halfHeight / rest.distance) * 180 / Math.PI;
    const heightOffset = -.02 - (1 - 2 * frame.y) * halfHeight - rest.centerY;
    const widthOffset = -(2 * frame.x - 1) * halfHeight * camera.aspect;
    camera.position.x += widthOffset * weight;
    target.x += widthOffset * weight;
    camera.position.y += heightOffset * weight;
    target.y += heightOffset * weight;
    fov += (restingFov - keys[0][3]) * weight;
  }
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  neutral.lookAt(camera.position, target, up);
  view.setFromRotationMatrix(neutral);
  const plunge = ease(.033,.068,progress) * (1 - ease(.072,.127,progress));
  const loop = Math.sin(progress * 22) * ease(.44, .49, progress) * (1 - ease(.56, .62, progress));
  up.set(-.27 * plunge + .083 * loop, 1, 0);
  if (Math.abs(up.x) < .0001) {
    camera.quaternion.copy(view);
    up.set(0, 1, 0);
    return;
  }
  neutral.lookAt(camera.position, target, up);
  overshoot.setFromRotationMatrix(neutral);
  camera.quaternion.copy(view).slerp(overshoot, narrow ? .22 : .48);
  up.set(0, 1, 0);
}
