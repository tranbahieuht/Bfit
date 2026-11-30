import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, CubicBezierCurve3, Curve, Float32BufferAttribute, Vector3,
} from 'three';

export const TAU = 2 * Math.PI;
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
type Point = [number, number];
type Edge = [Point, Point, Point, Point];
type Size = number | ((fraction: number) => number);

function surface(count: number, sides: number, wrap: boolean,
  sampleRow: (t: number, row: number) => (angle: number) => Vector3, seamShift = 0,
) {
  const bands = wrap ? count : count + 1;
  const vertices = new Float32Array(bands * sides * 3);
  // WebGL reserves 65535 as the fixed restart index for unsigned short buffers.
  const indices = bands*sides > 65535 ? new Uint32Array(count*sides*6) : new Uint16Array(count*sides*6);
  let vertex = 0, index = 0;
  for (let i = 0; i < bands; i++) {
    const sample = sampleRow(i / count, i);
    for (let side = 0; side < sides; side++) {
      const { x, y, z } = sample(side / sides * TAU);
      vertices[vertex++] = x;
      vertices[vertex++] = y;
      vertices[vertex++] = z;
      if (i === count) continue;
      const next = (i + 1) % bands;
      const edge = (side + 1) % sides;
      const shift = next === 0 ? seamShift : 0;
      const nextSide = next * sides + (side + shift) % sides;
      const nextEdge = next * sides + (edge + shift) % sides;
      indices[index++] = i * sides + side;
      indices[index++] = i * sides + edge;
      indices[index++] = nextSide;
      indices[index++] = i * sides + edge;
      indices[index++] = nextEdge;
      indices[index++] = nextSide;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function ribbon(curve: Curve<Vector3>, count: number, sides: number, width: Size, height: Size, twist = 0, closed = false) {
  const frame = curve.computeFrenetFrames(count, closed);
  const build = (size: Size, t: number) => typeof size === 'number' ? size : size(t);
  const center = new Vector3(), point = new Vector3();
  return surface(count, sides, closed, (t, i) => {
    curve.getPointAt(t, center);
    const w = build(width, t), h = build(height, t), roll = t * twist;
    return (angle) => point.copy(center).addScaledVector(frame.normals[i], Math.cos(angle + roll) * w)
      .addScaledVector(frame.binormals[i], Math.sin(angle + roll) * h);
  });
}

export function foilRibbon(curve: Curve<Vector3>, count: number, sides: number, width: Size, twist: number, closed = false) {
  const frame = curve.computeFrenetFrames(count, closed);
  const center = new Vector3(), point = new Vector3();
  return surface(count, sides, closed, (t, i) => {
    curve.getPointAt(t, center);
    const turn = t * twist;
    const cosine = Math.cos(turn), sine = Math.sin(turn);
    const w = typeof width === 'number' ? width : width(t);
    return (angle) => {
      const { across, depth } = foil(angle, w, .19, .20);
      const ledge = .038 * w * Math.exp(-(((across - .84) / .115) ** 2));
      const a = (across - .5) * w, b = depth + ledge;
      return point.copy(center).addScaledVector(frame.normals[i], a*cosine - b*sine)
        .addScaledVector(frame.binormals[i], a*sine + b*cosine);
    };
  });
}

export function moebiusRibbon(curve: Curve<Vector3>, count: number, sides: number, width: (t: number) => number) {
  const perimeter = sides + sides % 2;
  const frame = curve.computeFrenetFrames(count, true);
  const center = new Vector3(), point = new Vector3();
  return surface(count, perimeter, true, (t, i) => {
    curve.getPointAt(t, center);
    const roll = t * Math.PI + .34 * Math.sin(TAU * t);
    const cosine = Math.cos(roll), sine = Math.sin(roll);
    const span = width(t);
    return (angle) => {
      const across = .5 * span * Math.cos(angle);
      const section = Math.sin(angle);
      const thickness = span * .088 * Math.sign(section) * Math.abs(section) ** .64;
      return point.copy(center).addScaledVector(frame.normals[i], across*cosine - thickness*sine)
        .addScaledVector(frame.binormals[i], across*sine + thickness*cosine);
    };
  }, perimeter / 2);
}

class ParametricCurve extends Curve<Vector3> {
  constructor(private readonly point: (t: number) => Vector3) { super(); this.arcLengthDivisions = 420; }
  getPoint(t: number, out = new Vector3()) { return out.copy(this.point(t)); }
}

export const parametric = (point: (t: number) => Vector3) => new ParametricCurve(point);
export const spline = (...points: Vector3[]) => new CatmullRomCurve3(points, false, 'centripetal');
export const bezier = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => new CubicBezierCurve3(a, b, c, d);
export const logoPoint = (x: number, y: number, z = 0) => v((x - 277) / 143, (207 - y) / 143, z);

// Paired boundaries follow the face of the supplied mark, including its tapered terminals.
const crownOutside: Edge[] = [
  [[51,110],[95,50],[181,19],[270,11]],
  [[270,11],[377,2],[467,20],[497,74]],
  [[497,74],[526,120],[499,155],[454,175]],
  [[454,175],[421,191],[365,196.5],[315,221]],
  [[315,221],[255,243],[191,251],[141,287]],
  [[141,287],[82,321],[30,367],[20,410]],
];
const crownInside: Edge[] = [
  [[51,110],[96,51],[171,24.5],[255,35.5]],
  [[255,35.5],[321,41],[375,60],[400,83]],
  [[400,83],[430,105],[428,128],[399,149]],
  [[399,149],[372,167],[318,177],[270,185]],
  [[270,185],[205,198],[145,212],[102,241]],
  [[102,241],[42,276],[2,347],[20,410]],
];
const heelOutside: Edge[] = [
  [[363,198],[422,200],[499,212],[525,264]],
  [[525,264],[558,302],[531,345],[488,371]],
  [[488,371],[444,393],[394,393],[327,382]],
  [[327,382],[265,374],[215,358],[170,358]],
  [[170,358],[104,354.5],[46,382],[20,410]],
];
const heelInside: Edge[] = [
  [[363,198],[400,207],[449,229],[473,263]],
  [[473,263],[496,305],[461,334],[417,348]],
  [[417,348],[387,360],[349,360],[305,356]],
  [[305,356],[257,352],[206,337],[167,345]],
  [[167,345],[106,344],[45,370],[20,410]],
];

function foil(angle: number, width: number, bank: number, bow: number) {
  const across = (1 - Math.cos(angle)) * .5;
  const face = Math.sin(angle);
  const bevel = Math.sign(face) * Math.abs(face) ** .57;
  return {
    across,
    depth: width * ((across - .5) * bank + Math.sin(Math.PI * across) * bow)
      + width * .086 * bevel,
  };
}

function bankCurves(edges: Edge[]) {
  const curves = edges.map(([a, b, c, d]) => bezier(logoPoint(...a), logoPoint(...b), logoPoint(...c), logoPoint(...d)));
  for (let i = 1; i < curves.length; i++) {
    const previous = curves[i - 1];
    const next = curves[i];
    const tangent = next.v1.clone().sub(previous.v2).multiplyScalar(.5);
    previous.v2.copy(previous.v3).sub(tangent);
    next.v1.copy(next.v0).add(tangent);
  }
  return curves;
}

// Each station specifies the projected position of the roll, its depth, and the
// tilt of the broad face. The two outer banks still define the planar silhouette.
const crownRoll = [
  [.081,.23,-.25], [.066,.31,-.16], [.071,.29,.12],
  [.116,.32,.22], [.25,.43,.25], [.43,.45,.27],
  [.32,.37,.18], [.24,.32,-.03], [.14,.28,-.29],
] as const;
const heelRoll = [
  [.09,.24,-.20], [.075,.29,-.12], [.14,.33,.19],
  [.24,.30,.25], [.30,.35,.07], [.27,.37,-.02],
  [.31,.29,-.17], [.37,.26,-.24], [.19,.20,-.27],
] as const;

function rollAt(stations: typeof crownRoll | typeof heelRoll, t: number) {
  const coordinate = t * (stations.length - 1);
  const i = Math.min(stations.length - 2, Math.floor(coordinate));
  const s = coordinate - i;
  const blend = (axis: number) => {
    const a = stations[i][axis];
    const b = stations[i + 1][axis];
    const m = (b - stations[Math.max(0,i - 1)][axis]) * .5;
    const n = (stations[Math.min(stations.length - 1,i + 2)][axis] - a) * .5;
    return a + s * (m + s * (3 * (b - a) - 2 * m - n + s * (2 * (a - b) + m + n)));
  };
  return { crest: blend(0), rise: blend(1), tilt: blend(2) };
}

function rolledFoil(angle: number, width: number, roll: ReturnType<typeof rollAt>, returnDepth: number) {
  const across = (1 - Math.cos(angle)) * .5;
  const face = Math.sin(angle);
  const distance = across - roll.crest;
  const rising = 1 / roll.crest;
  const falling = -.48 / (1 - roll.crest);
  const shoulder = .5 * (rising + falling) * distance
    + .5 * (falling - rising) * Math.hypot(distance, .028);
  const returnWall = returnDepth * (Math.max(0,across - .63) / .37) ** 1.65;
  const camber = .044 * Math.sin(Math.PI * across);
  const surface = roll.rise * (shoulder + .45) + (across - .5) * roll.tilt + camber - returnWall;
  const thickness = .040 + .020 * (1 - across);
  return { across, depth: width * (surface + thickness * Math.sign(face) * Math.abs(face) ** .62) };
}

export function logoRibbons(detail: number, opening: boolean) {
  return [[crownOutside, crownInside], [heelOutside, heelInside]].map(([outside, inside], part) => {
    const a = bankCurves(outside);
    const b = bankCurves(inside);
    const segments = a.length * Math.max(56, detail * 2);
    const sides = detail >= 32 ? 88 : 64;
    const flexAxis = v(.04, part ? -.13 : .065, 0);
    const stations = part ? heelRoll : crownRoll;
    const rolls = Array.from({ length: segments + 1 }, (_, i) => rollAt(stations, i / segments));
    const returnDepths = rolls.map((_, i) => {
      const t = i / segments;
      return part ? .076 * smooth(.1,.27,t) * (1 - smooth(.53,.74,t))
        : .278 * smooth(.16,.29,t) * (1 - smooth(.47,.59,t));
    });
    const point = new Vector3();
    const profile = (t: number, row: number, flex: number) => {
      const index = Math.min(a.length - 1, Math.floor(t * a.length));
      const local = t * a.length - index;
      const edge = a[index].getPoint(local);
      const inner = b[index].getPoint(local);
      const width = edge.distanceTo(inner);
      const crownDepth = .04 + .1 * Math.sin(t * TAU - .8);
      const heelDepth = -.22 + .09 * Math.sin(t * TAU - .4);
      const seam = smooth(.86,1,t);
      const base = part ? heelDepth + (crownDepth - heelDepth) * seam : crownDepth;
      const lift = flex * Math.sin(Math.PI * t) ** 2;
      return (angle: number) => {
        const { across, depth } = rolledFoil(angle, width, rolls[row], returnDepths[row]);
        return point.copy(edge).lerp(inner, across)
          .setZ(base + depth - lift * (part ? .22 : .13) * (.4 + across))
          .addScaledVector(flexAxis, lift);
      };
    };
    const geometry = surface(segments, sides, false, (t, row) => profile(t, row, 0));
    const coordinates = new Float32Array((segments + 1) * sides * 4);
    for (let row = 0; row <= segments; row++) {
      for (let side = 0; side < sides; side++) {
        const angle = side / sides * TAU;
        const offset = (row * sides + side) * 4;
        coordinates.set([row / segments, (1 - Math.cos(angle)) * .5, Math.sin(angle), part], offset);
      }
    }
    geometry.setAttribute('foilCoordinates', new Float32BufferAttribute(coordinates, 4));
    if (opening) {
      const open = surface(segments, sides, false, (t, row) => profile(t, row, 1));
      geometry.morphAttributes.position = [open.getAttribute('position')];
      geometry.morphAttributes.normal = [open.getAttribute('normal')];
      open.dispose();
    }
    return geometry;
  });
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function helixPoint(t: number, strand = 0) {
  const angle = t * TAU * 2.26 + strand * Math.PI + .27;
  const expansion = smooth(.018, .35, t);
  const radius = .29 + 1.41 * expansion + .13 * Math.sin(t * 17) * expansion;
  const centerX = .54 + .86 * smooth(.04,.49,t) - .77 * smooth(.57,1,t) + .30 * Math.sin(t * Math.PI);
  const centerY = .19 + .25 * Math.sin(t * 6);
  return v(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius * (.87 + .18 * Math.sin(t * 7)), -.82 - t * 20.54);
}

export function helixLamella(strand: number, detail: number, sides: number) {
  const axis = new Vector3();
  const outward = new Vector3();
  const transverse = new Vector3(), point = new Vector3();
  const join = helixPoint(0, strand);
  const joinTangent = helixPoint(.012,strand).sub(join).multiplyScalar(2.35);
  const launch = .042;
  const bodyAt = (u: number) => helixPoint((u - launch) / (1 - launch), strand);
  function build(origin: Vector3) {
    const root = bezier(origin, origin.clone().add(v(strand === 0 ? .11 : -.35,.07,-.17)),
      join.clone().sub(joinTangent), join);
    const centerAt = (u: number) => u < launch ? root.getPoint(u / launch) : bodyAt(u);
    return surface(detail * 12, Math.max(21, sides * 2), false, (u) => {
      const t = Math.max(0,(u - launch) / (1 - launch));
      const center = centerAt(u);
      const lead = centerAt(Math.min(1,u + .0003));
      axis.copy(lead).sub(centerAt(Math.max(0,u - .0003))).normalize();
      const azimuth = t * TAU * 2.26 + strand * Math.PI + .27
        + (u < launch ? (strand === 0 ? -.47 : .4) * (1 - u / launch) : 0);
      outward.set(Math.cos(azimuth), Math.sin(azimuth), 0);
      outward.addScaledVector(axis, -outward.dot(axis)).normalize();
      transverse.crossVectors(axis, outward).normalize();
      const open = smooth(0,.32,t);
      const profile = .018 + (.10 + open * (.64 + .12 * Math.sin(t * 17 + strand))) * smooth(0,.055,t) * (1 - .95 * smooth(.84,1,t))
        + (u < launch ? .048 * Math.sin(Math.PI * u / launch) : 0);
      const bank = .13 + .42 * Math.sin(t * 6 + strand * .8);
      return (angle) => {
        const { across, depth } = foil(angle, profile, bank, .18);
        const ridge = profile * .035 * Math.exp(-(((across - .78) / .14) ** 2)) * open;
        const innerFold = profile * .024 * Math.exp(-(((across - .23) / .095) ** 2)) * open;
        return point.copy(center).addScaledVector(outward, (across - .5) * profile)
          .addScaledVector(transverse, depth + ridge - innerFold);
      };
    });
  }
  // Root centers sit inside the mark at the two ends of its opening gesture.
  const geometry = build(strand === 0 ? logoPoint(369,181,.143) : logoPoint(417,211,-.204));
  const opened = build(strand === 0 ? logoPoint(369,181,.099) : logoPoint(417,211,-.367));
  geometry.morphAttributes.position = [opened.getAttribute('position')];
  geometry.morphAttributes.normal = [opened.getAttribute('normal')];
  opened.dispose();
  return geometry;
}

export function timelinePoint(t: number) {
  const angle = TAU * t;
  const x = Math.sin(angle);
  const y = Math.cos(angle);
  return v(1.55 + 3.05 * x / (1 + .17 * y*y), .08 + 2.35 * x*y / (1 + .52 * y*y) + .31 * x + .13 * y,
    -45.7 + 1.51 * y + .37 * Math.sin(2 * angle + .17));
}

export function infinityPoint(t: number) {
  const angle = TAU * t;
  const x = Math.cos(angle);
  return v(1.55 + 2.65 * Math.sin(angle) / (1 + x * x), .08 + 2.5 * Math.sin(angle) * x / (1 + x * x), -45.7 + .87 * x);
}


export function randomSequence(initial: number) {
  let seed = initial;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
