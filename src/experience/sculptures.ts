import {
  type BufferGeometry, type Curve, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, PlaneGeometry, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bezier, foilRibbon, helixLamella, helixPoint, infinityPoint, logoPoint, logoRibbons, parametric, ribbon, spline, TAU, v } from './geometry';
import type { Palette } from './materials';

export type Quality = { detail: number; sides: number; branches: number; threads: number; particles: number; dpr: number };

function batch(parent: Group, pieces: BufferGeometry[], material: Palette[keyof Palette]) {
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const mesh = new Mesh(merged, material);
  parent.add(mesh);
  return mesh;
}

function strand(a: Vector3, b: Vector3, bend: Vector3) {
  return bezier(a, a.clone().lerp(b, .28).add(bend), a.clone().lerp(b, .68).addScaledVector(bend, -.41), b);
}

function flarePlate(width: number, height: number, phase: number, palette: Palette) {
  const geometry = new PlaneGeometry(width, height);
  geometry.setAttribute('sparkPhase', new Float32BufferAttribute(Array(4).fill(phase), 1));
  return new Mesh(geometry, palette.corona);
}

function foilAnchor(band: Mesh, t: number, across: number) {
  const coords = band.geometry.getAttribute('foilCoordinates');
  let closest = Infinity;
  let index = 0;
  for (let i = 0; i < coords.count; i++) {
    if (coords.getZ(i) < .01) continue;
    const error = (coords.getX(i) - t) ** 2 + (coords.getY(i) - across) ** 2;
    if (error < closest) {
      index = i;
      closest = error;
    }
  }
  const closed = new Vector3().fromBufferAttribute(band.geometry.getAttribute('position'), index);
  const open = band.geometry.morphAttributes.position?.[0];
  return { closed, opened: open ? new Vector3().fromBufferAttribute(open, index) : closed };
}

export function logo(palette: Palette, quality: Quality, opening = false) {
  const group = new Group();
  const bands = logoRibbons(quality.detail, opening).map((geometry) => new Mesh(geometry, palette.sculpture));
  group.add(...bands);
  const detail = new Group();
  group.add(detail);
  const junctions = [logoPoint(328, 117, -.17), logoPoint(254, 305, -.325), logoPoint(378, 274, -.295)];
  // The three fans follow the direction changes and branching of the supplied artwork.
  const strands = [
    [0,[295,89],[208,21],[98,68],-.28],
    [0,[296,88],[267,45],[217,38],-.28],
    [0,[312,80],[283,62],[261,58],-.30],
    [0,[320,145],[295,172],[235,197],-.16],
    [0,[330,143],[317,163],[283,185],-.19],
    [0,[355,130],[366,146],[390,154],-.20],
    [0,[351,123],[374,138],[400,151],-.31],
    [0,[345,119],[366,117],[386,105],-.31],
    [1,[260,271],[282,233],[321,214],-.27],
    [1,[262,276],[279,248],[303,230],-.33],
    [1,[272,342],[312,366],[389,385],-.22],
    [1,[278,347],[315,364],[349,368],-.23],
    [1,[222,305],[198,333],[150,336],-.36],
    [1,[229,295],[216,282],[197,287],-.44],
    [2,[361,302],[330,344],[301,357],-.25],
    [2,[395,257],[413,244],[454,236],-.34],
    [2,[408,268],[425,257],[450,252],-.44],
  ] as const;
  const principal = new Set([0,1,3,5,8,10,12,14,15]);
  const secondary = new Set([4,9,11,13,16]);
  const paths: BufferGeometry[][] = [[],[]];
  const curves: Curve<Vector3>[] = [];
  for (const [i,[source, a, b, end, depth]] of strands.entries()) {
    const start = junctions[source];
    const bend = opening ? (i % 3 - 1) * 9 : 0;
    const curve = bezier(start, logoPoint(a[0] + bend, a[1] - .62 * bend, start.z - .025),
      logoPoint(b[0] - .45 * bend, b[1] - .75 * bend, depth - .022), logoPoint(end[0], end[1], depth));
    const featured = principal.has(i);
    curves.push(curve);
    if (opening && !featured && !secondary.has(i)) continue;
    paths[featured ? 0 : 1].push(ribbon(curve, 46, 8, (t) => .00045 + (featured ? .0048 : .00255)
      * (1 - t) ** .7 * (opening ? .73 + .58 * Math.sin(Math.PI * t) : 1),
    (t) => .0003 + .0025 * (1 - t)));
  }
  const link = bezier(junctions[2], logoPoint(345, opening ? 323 : 305, -.355),
    logoPoint(290, opening ? 344 : 337, -.387), junctions[1]);
  paths[0].push(ribbon(link, 48, 8, (t) => .0027 + .0009 * Math.cos(TAU * t), .0018));
  for (const [i, path] of [curves[0],curves[3],curves[5],curves[8],curves[10],curves[14],curves[15],link].entries()) {
    if (opening && i % 2 !== 0) continue;
    const side = i % 2 === 0 ? -1 : 1;
    for (const [split, length] of opening ? [[.43,.34]] : [[.23,.27],[.54,.35]]) {
      const root = path.getPoint(split);
      const tip = path.getPoint(split + length);
      const tangent = path.getTangent(split);
      const spread = v(-tangent.y * side, tangent.x * side, -.27).multiplyScalar(.106);
      tip.add(spread);
      const fork = bezier(root, root.clone().addScaledVector(tangent, .08),
        root.clone().lerp(tip, .68).addScaledVector(spread, .15), tip);
      paths[1].push(ribbon(fork, 31, 6, (t) => .00018 + .0017 * (1 - t), .00075));
    }
  }
  batch(detail, paths[0], opening ? palette.openingThreads : palette.threads);
  batch(detail, paths[1], opening ? palette.openingFineThreads : palette.fineThreads);
  const junctionMaterial = opening ? palette.pearl : palette.nickel;
  const studs = new IcosahedronGeometry(1, 4);
  const halos: Mesh[] = [];
  for (const [i, point] of junctions.entries()) {
    const stud = new Mesh(studs.clone(), junctionMaterial);
    stud.position.copy(point);
    const size = (opening ? [.037,.032,.028] : [.051,.043,.038])[i];
    stud.scale.set(size, size, .73 * size);
    detail.add(stud);
    if (opening) continue;
    const bezel = new Mesh(new TorusGeometry(size * .92, size * .059, 7, 32), palette.titanium);
    bezel.position.copy(point);
    bezel.position.z += .014;
    bezel.rotation.set(.12 * (i - 1), -.19, 0);
    detail.add(bezel);
    const sizeOfLight = .34 - i * .033;
    const halo = flarePlate(sizeOfLight, sizeOfLight, i / 2, palette);
    halo.position.copy(point);
    halo.position.z += size * 1.02;
    detail.add(halo);
    halos.push(halo);
  }
  const pulsePaths = opening ? [curves[0], curves[8], link] : [curves[0],curves[3],curves[8],curves[10],curves[15],link];
  const sparks = pulsePaths.map((curve, i) => {
    const spark = new Mesh(studs.clone(), junctionMaterial);
    detail.add(spark);
    return { spark, curve, offset: i * (opening ? .19 : .094) };
  });
  const follow = new Vector3();
  const reflections = (opening ? [] : [
    { band: bands[0], phase: 1.3, size: [.67,.43], angle: .52, start: [.781,.89], end: [.611,.81] },
    { band: bands[1], phase: 1.8, size: [.56,.23], angle: .86, start: [.331,.27], end: [.491,.27] },
  ]).map(({band, phase, size, angle, start, end}) => {
    const shine = flarePlate(size[0], size[1], phase, palette);
    shine.rotation.z = angle;
    band.add(shine);
    return { band, shine, start: foilAnchor(band, start[0], start[1]), end: foilAnchor(band, end[0], end[1]) };
  });
  studs.dispose();
  return {
    group, bands, detail,
    illuminate(travel: number, time = 0) {
      for (const { band, shine, start, end } of reflections) {
        const open = band.morphTargetInfluences?.[0] ?? 0;
        follow.copy(end.closed).lerp(end.opened, open);
        shine.position.copy(start.closed).lerp(start.opened, open).lerp(follow, travel);
        shine.position.z += .035;
        shine.scale.setScalar(1 + .22 * travel);
      }
      for (const [i, halo] of halos.entries()) {
        const shift = Math.sin(Math.PI * Math.max(0, Math.min(1, (travel - i * .12) * 1.42)));
        halo.scale.setScalar(1 + shift * .33);
      }
      for (const { spark, curve, offset } of sparks) {
        const approach = (travel - offset) * 1.54;
        const idle = ((time * (opening ? .097 : .158) + 1 - offset * 1.85) % 1 + 1) % 1;
        const resting = (1 - Math.min(1, travel * 4.7)) * Math.min(1,time);
        const phase = Math.max(0, Math.min(1, approach + resting * idle * .62));
        curve.getPointAt(phase, spark.position);
        spark.position.z += .003;
        const fade = 1 - resting + resting * Math.sin(Math.PI * idle) ** 2;
        const radius = opening ? .006 + .003 * travel : .004 + .009 * Math.min(1,travel * 3.8);
        spark.scale.setScalar(fade * radius * Math.sin(Math.PI * phase) ** 2);
      }
    },
  };
}

export function dna(palette: Palette, quality: Quality) {
  const group = new Group();
  const rails = [0,1].map((i) => helixLamella(i, quality.detail, quality.sides));
  const rootMesh = batch(group, rails, palette.lamella);
  const bridges: BufferGeometry[] = [];
  const seams: BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const t = .29 + i * .075 + Math.sin(i * 1.39) * .015;
    const a = helixPoint(t);
    const b = helixPoint(t + .049, 1);
    const sway = Math.sin(i * 1.77);
    const middle = a.clone().lerp(b, .52).add(v(.36 * Math.cos(i), .49 * sway, -.72));
    const connection = spline(a, a.clone().lerp(middle,.47).add(v(.045,.21,-.27)), middle,
      middle.clone().lerp(b,.42).add(v(.22,-.29,.04)), b);
    const radius = (n: number) => .0015 + .10 * Math.sin(Math.PI * n) ** 1.4;
    bridges.push(ribbon(connection, 48, 15, radius, (n) => radius(n) * .38, .72 + i * .12));
    const fork = helixPoint(t + .074, 1);
    const join = connection.getPoint(.57);
    const branch = strand(join, fork, v(.18, -.20 - .08 * sway, -.33));
    seams.push(ribbon(branch, 30, 12, (n) => .002 + .035 * Math.sin(Math.PI * n), (n) => .002 + .021 * Math.sin(Math.PI * n), .65));
  }
  batch(group, bridges, palette.membrane);
  batch(group, seams, palette.membrane);
  const groove = new Group();
  group.add(groove);
  const ribbing: BufferGeometry[] = [];
  for (let strand=0;strand<2;strand++) {
    for (let layer=0;layer<(quality.detail>=27?4:2);layer++) {
      const curve=parametric((u)=>{
        const t=.075+.863*u;
        const point=helixPoint(t,strand);
        const angle=t*TAU*2.26+strand*Math.PI+.27;
        const crest=.07+.14* Math.sin(Math.PI*u)**.62+layer*.027;
        return point.add(v(Math.cos(angle)*crest,Math.sin(angle)*crest,.044*Math.sin(TAU*u+layer*.51)-.04));
      });
      ribbing.push(ribbon(curve,quality.detail*6,7,(t)=>.001+.009*Math.sin(Math.PI*t)**.54,.005,.4));
    }
    for(let i=0;i<(quality.detail>=27?13:8);i++){
      const t=.21+i*.053;
      const start=helixPoint(t,strand);
      const end=helixPoint(t + .033,strand);
      const angle=t*TAU*2.26+strand*Math.PI+.27;
      const bulge=v(Math.cos(angle)*.20,Math.sin(angle)*.20,.06);
      const band=bezier(start,start.clone().lerp(end,.24).add(bulge),start.clone().lerp(end,.68).add(bulge),end);
      ribbing.push(ribbon(band,24,8,(u)=>.004+.024*Math.sin(Math.PI*u)**.64,.014,.36));
    }
  }
  batch(groove,ribbing,palette.membrane);
  return { group, rootMesh, groove };
}

export function connectiveFibers(material: Palette['graphite'], quality: Quality, shell: (t:number, point:Vector3)=>Vector3) {
  const group = new Group();
  const lines = [];
  const count=Math.max(4,Math.round(quality.threads*.36));
  for (let i = 0; i < count; i++) {
    const t = i / count * TAU;
    const point=shell((.29+i*.123)%1,new Vector3()).add(v(1.12,.08,-58.6));
    const path = spline(
      point,
      v(1.85 + Math.sin(t) * 1.5, .30 + Math.cos(t) * 1.5, -65.5),
      v(.63 + Math.cos(t * 2) * 1.82, Math.sin(t * 2) * 1.22, -73.5),
      v(1.35 + Math.cos(t) * 1.16, Math.sin(t) * 1.0, -81.2),
      v(1.36, -.02, -90.1)
    );
    const taper = (s: number) => Math.sin(s * Math.PI) ** 1.4;
    lines.push(i < 2
      ? foilRibbon(path, quality.detail * 4, 18, (s) => .005 + (.15 - i * .036) * taper(s), .84)
      : ribbon(path, quality.detail * 3, 8, (s) => .003 + (.012 + i % 3 * .007) * taper(s), .009));
  }
  batch(group, lines, material);
  return group;
}

export function recollection(palette: Palette, quality: Quality) {
  const paths = [
    parametric((t) => v((t - .5) * 3.8, Math.sin(t * TAU * 3.2) * .53, Math.cos(t * TAU * 3.2) * .53)),
    parametric((t) => v((t - .5) * 3.8, -Math.sin(t * TAU * 3.2) * .53, -Math.cos(t * TAU * 3.2) * .53)),
    parametric((t) => infinityPoint(t).sub(v(1.55, .08, -45.7))),
    spline(v(-2.1, -1, -.8), v(-1.1, .8, 0), v(.15, -.26, .45), v(1.9, .15, -.6)),
  ];
  return paths.map((path, i) =>
    new Mesh(ribbon(path, quality.detail * 4, quality.sides, i === 2 ? .13 : .031, .023, 0, i === 2), i === 2 ? palette.graphite : palette.fiber));
}
