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
  [.44,  [.91,.43,-39.5], [.58,.07,-45.5], 48],
  [.485, [1.14,.09,-41.7], [1.12,.16,-45.6], 47],
  [.523, [3.08,.87,-43.45], [1.3,.12,-45.5], 51],
  [.55,  [3.82,.14,-45.06], [1.48,-.10,-46.1], 54],
  [.575, [2.71,-.42,-46.78], [1.2,0,-52.8], 54],
  [.60,  [1.23,-.63,-51.92], [.98,.01,-58.45], 46],
  [.65,  [.15,-.18,-53.98], [.98,.07,-58.6], 43],
  [.708, [-.63,.41,-55.3], [.85,.08,-59.9], 48],
  [.728, [-.57,.52,-59.27], [.96,.11,-65.2], 50],
  [.74,  [.32,.33,-61.8], [1.13,.10,-70.5], 50],
  [.809, [.47,-.38,-69.57], [1.51,.04,-79.2], 52],
  [.862, [.07,.18,-77.35], [1.04,.12,-90.05], 47],
  [.88,  [1.09,.12,-88.27], [1.46,.03,-91.08], 48],
  [.888, [1.45,.25,-87.28], [1.47,.03,-91.2], 48],
  [.907, [.25,.06,-84.20], [.17,.03,-91.2], 39],
  [.928, [.16,.05,-83.78], [.14,.03,-91.2], 38],
  [.954, [.14,.04,-83.35], [.13,.03,-91.2], 38],
  [1,    [.16,.04,-82.54], [.14,.03,-91.2], 38],
];

const eye = spline(...keys.map(([, point]) => v(...point)));
const targets = spline(...keys.map(([, , point]) => v(...point)));
const samples = 22;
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
function atDistance(shot:number,u:number){
  const table=shotLengths[shot];
  const rate=shotRates[shot];
  const left=2*shotRates[Math.max(0,shot-1)]/(rate+shotRates[Math.max(0,shot-1)]);
  const right=2*shotRates[Math.min(shotRates.length-1,shot+1)]/(rate+shotRates[Math.min(shotRates.length-1,shot+1)]);
  const limit=Math.min(1,3/(left+right));
  const distance=(u*u*(3-2*u)+limit*u*(1-u)*(left*(1-u)-right*u))*table[samples];
  let interval=0;
  while(interval<samples-1 && table[interval+1]<distance) interval++;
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

export function placeCamera(camera: PerspectiveCamera, progress: number, driftX: number, driftY: number, narrow: boolean) {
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
  const framing = Math.max(atOrigin, atReturn);
  camera.position.x += driftX * framing * .095;
  camera.position.y += driftY * framing * .062;

  if (narrow) {
    const portraitFrame = heroFraming(camera.aspect);
    const dnaClearance = ease(.155,.177,progress) * (1 - ease(.190,.214,progress));
    const portraitX = 1.52 * atReturn;
    const holdLoop = ease(.423,.456,progress) * (1 - ease(.517,.551,progress));
    const liftCore = ease(.583,.611,progress) * (1 - ease(.668,.711,progress));
    const clearingNerves = ease(.363, .394, progress) * (1 - ease(.441, .464, progress));
    const clearingLoop = ease(.534, .550, progress) * (1 - ease(.576, .607, progress));
    const interiorShift = .42 * ease(.111,.170,progress) * (1 - Math.max(clearingNerves, clearingLoop));
    const portraitY = portraitFrame.lift * atOrigin - 1.36 * atReturn - (1 - framing) * interiorShift;
    camera.position.x += portraitX + .48 * dnaClearance;
    camera.position.y += portraitY;
    camera.position.z += atOrigin * portraitFrame.extra + atReturn * 4.63 + 1.25 * holdLoop;
    target.x += portraitX + .94 * holdLoop;
    target.y += portraitY - .66 * liftCore;
    target.x -= .35 * ease(.081,.101,progress) * (1 - ease(.123,.154,progress));
  }
  const fov = mix(a[3], b[3], ease(0, 1, u)) + (narrow ? 4 * (1 - atOrigin) : 0);
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  neutral.lookAt(camera.position, target, up);
  view.setFromRotationMatrix(neutral);
  const plunge = ease(.033,.068,progress) * (1 - ease(.072,.127,progress));
  const loop = Math.sin(progress * 22) * ease(.44, .49, progress) * (1 - ease(.56, .62, progress));
  up.set(-.27 * plunge + .13 * loop, 1, 0);
  neutral.lookAt(camera.position, target, up);
  overshoot.setFromRotationMatrix(neutral);
  camera.quaternion.copy(view).slerp(overshoot, narrow ? .22 : .48);
  up.set(0, 1, 0);
}
