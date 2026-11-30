import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { ease } from './camera';
import { helixPoint, spline, timelinePoint, v } from './geometry';
import { spectralUniforms, type Spectrum } from './spectrum';

type Point = [number, number, number];
type Strand = { points: Point[]; width: number; twist: number; phase: number; fine?: boolean };

const crown: Strand[] = [
  { points: [[5.9,2.4,-5.2],[3.4,2.05,-2.5],[1.89,1.14,-.48],[1.16,.53,-.44],[-.35,-.36,-1.36],[-3.3,-1.60,-3.7]], width: .64, twist: 1.1, phase: .4 },
  { points: [[6,1.91,-5],[3.2,1.57,-2.4],[1.77,.95,-.38],[.84,.45,-.62],[-1.12,-.61,-1.8],[-3.8,-1.88,-4.1]], width: .13, twist: 1.8, phase: 2.2 },
  { points: [[5.5,2.72,-5],[3.04,2.03,-2.14],[1.88,1.25,-.22],[1.16,.58,-.39],[-.18,-.33,-1.39],[-3.1,-1.2,-3.54]], width: .10, twist: 1.6, phase: 5.4, fine: true },
];
const heel: Strand[] = [
  { points: [[-5.0,-2.62,2.7],[-3.2,-1.92,1.43],[-1.72,-1.31,.22],[-.52,-1.31,-.21],[1.37,-.99,-.55],[3.9,-.25,-3.22]], width: .45, twist: 1.5, phase: 1.4 },
  { points: [[-4.67,-2.34,2.8],[-3.4,-1.83,1.36],[-1.68,-1.21,.18],[-.16,-1.45,-.41],[1.2,-1.08,-.65],[4.67,-.07,-3.8]], width: .12, twist: 1.83, phase: 4.6, fine: true },
  { points: [[5.6,2.11,2.1],[3.6,1.86,1.52],[2.38,1.06,.78],[1.27,.49,-.38],[.51,.10,-1.42]], width: .37, twist: -1.8, phase: 3.5, fine: true },
];
const aperture: Strand[] = [
  { points: [[1.59,.77,-.16],[1.15,.36,-.32],[.74,.33,-1.62],[.23,-.41,-3.48],[.89,.43,-5.55],[1.68,.17,-8.4]], width: .24, twist: 2.34, phase: 3.1 },
  { points: [[1.83,.91,-.18],[1.23,.40,-.41],[.71,.48,-1.96],[.36,-.26,-3.87],[.74,.52,-5.71],[1.7,.41,-8.7]], width: .10, twist: 2.9, phase: 5.5, fine: true },
];
const pointTuple = (point: Vector3): Point => [point.x, point.y, point.z];
const environments: { strands: Strand[]; in: number; peak: number; hold: number; out: number; exposure: number }[] = [
  { strands: crown, in: 0, peak: 0, hold: .024, out: .069, exposure: .86 },
  { strands: heel, in: 0, peak: 0, hold: .024, out: .069, exposure: .61 },
  { strands: aperture, in: .022, peak: .049, hold: .076, out: .115, exposure: .90 },
  { strands: [
    { points: [[-.5,.27,-4], ...[.17,.30,.46,.65,.81,.94].map((t)=>pointTuple(helixPoint(t).add(v(.32,.42,-.38)))),[-1.3,.34,-24.0]], width: .48, twist: 3.9, phase: 1.8 },
  ], in: .074, peak: .106, hold: .240, out: .325, exposure: .64 },
  { strands: [
    { points: [[-4.4,-1.22,-25.1],[-2.1,-.63,-28.53],[-.58,.03,-30.73],[1.12,.38,-32.54],[.54,1.22,-35.0],[-.35,.68,-39.3]], width: .58, twist: -1.38, phase: 4.8 },
    { points: [[-2.8,2.02,-24.6],[-1.66,1.13,-27.1],[-.09,.44,-29.8],[-.49,.04,-32.1],[-1.65,-.14,-36.9]], width: .24, twist: 2.3, phase: 6.3, fine: true },
  ], in: .229, peak: .304, hold: .385, out: .465, exposure: .72 },
  { strands: [
    { points: [[-3.1,.41,-38.9], ...[-.13,0,.13,.25,.38,.5,.64,.76,.88,1.0]
      .map((t)=>pointTuple(timelinePoint(t).add(v(.22,-.25,-.62)))),[1.83,.43,-51.91]], width: .51, twist: 4.6, phase: 2.7 },
  ], in: .378, peak: .440, hold: .526, out: .631, exposure: .82 },
  { strands: [
    { points: [[-2.3,-.93,-49.6],[.14,-.57,-53.4],[.42,.55,-56.93],[1.85,1.16,-58.88],[2.94,-.13,-61.4],[1.1,-1.5,-65.3]], width: .42, twist: -2.7, phase: 4.5 },
  ], in: .532, peak: .610, hold: .715, out: .800, exposure: .78 },
  { strands: [
    { points: [[-2.4,-1.0,-75.6],[.19,.47,-81.6],[.98,.51,-85.9],[3.62,1.63,-88.9],[3.27,.27,-91.2],[.44,-.47,-92.5],[-.66,-1.28,-94.3]], width: .55, twist: 2.6, phase: 5.2 },
  ], in: .795, peak: .888, hold: .936, out: 1, exposure: .82 },
];

function streamGeometry(strands: Strand[]) {
  const positions: number[] = [], widths: number[] = [], coordinates: number[] = [], seeds: number[] = [], faces: number[] = [];
  const rows = 96, columns = 7;
  const point = new Vector3();
  const axis = new Vector3();
  for (const strand of strands) {
    const path = spline(...strand.points.map((point) => v(...point)));
    const frame = path.computeFrenetFrames(rows);
    const offset = positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      path.getPointAt(t, point);
      const angle = .46 + strand.twist * (t - .38) + .34 * Math.sin(t * 8 + strand.phase);
      const width = strand.width * (.08 + .92 * Math.sin(Math.PI * t) ** .76)
        * (.72 + .28 * Math.cos(4.2 * t + strand.phase));
      axis.copy(frame.normals[i]).multiplyScalar(width * Math.cos(angle)).addScaledVector(frame.binormals[i], width * Math.sin(angle));
      for (let j = 0; j <= columns; j++) {
        positions.push(point.x, point.y, point.z);
        widths.push(axis.x, axis.y, axis.z);
        coordinates.push(t, j / columns);
        seeds.push(strand.phase, strand.fine ? 1 : 0);
        if (i === rows || j === columns) continue;
        const index = offset + i * (columns + 1) + j;
        faces.push(index,index+1,index+columns+1,index+1,index+columns+2,index+columns+1);
      }
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('spread', new Float32BufferAttribute(widths, 3))
    .setAttribute('uv', new Float32BufferAttribute(coordinates, 2))
    .setAttribute('seed', new Float32BufferAttribute(seeds, 2))
    .setIndex(faces);
}

export function currents(spectrum: Spectrum) {
  const group = new Group();
  const uniforms = {
    ...spectrum, phase: { value: 0 }, exposure: { value: 0 }, detail: { value: 1 }, drift: { value: new Vector2() },
  };
  const material = new ShaderMaterial({
    uniforms, side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec3 spread;
      attribute vec2 seed;
      uniform float phase;
      uniform vec2 drift;
      varying vec4 cloth;
      varying float depth;
      void main() {
        cloth=vec4(uv,seed);
        float u=uv.x;
        float side=2.0*uv.y-1.0;
        float open=sin(u*3.14159265);
        float wave=sin(u*5.6-phase*.19+seed.x);
        float curl=sin(u*10.2+phase*.113+seed.x*1.7);
        float torsion=.38*wave+.27*curl;
        vec3 wing=spread*(cos(torsion)*side);
        wing.z+=length(spread)*(.49*sin(torsion+side*.71)*side+.19*side*side);
        vec3 p=position+wing;
        p+=open*vec3(.10*curl+.086*drift.x,.219*wave+.143*curl+.054*drift.y,.19*curl);
        vec4 view=modelViewMatrix*vec4(p,1.0);
        depth=-view.z;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: /* glsl */`
      uniform float phase,exposure,detail;
      varying vec4 cloth;
      varying float depth;
      ${spectralUniforms}
      void main() {
        if (depth<=.15 || depth>=33.0) discard;
        float u=cloth.x,v=cloth.y,seed=cloth.z;
        float envelope=sin(3.14159265*u)*pow(max(0.0,sin(3.14159265*v)),.70);
        float water=sin(u*14.5-phase*.48+seed+2.4*v)*.56
          +sin(u*32.5+phase*.31+seed-6.3*v)*.23;
        float ridge=.56+.23*sin(u*6.8-phase*.27+seed);
        float offset=(v-ridge)*5.1;
        float crest=exp(-offset*offset);
        float silk=.55+.45*cos(v*29.5+u*2.5+water*.58);
        float glint=pow(max(0.,cos(u*9.4+phase*.42+seed+water)),5.);
        float shafts=smoothstep(.15,.93,.59+.45*water)*(.22+.65*crest);
        vec3 tint=mix(chromaBody,chromaEdge,.33+.49*crest);
        tint=mix(tint,chromaLight,(.09+.43*glint)*crest);
        float visible=exposure*envelope*smoothstep(.15,2.45,depth)*(1.0-smoothstep(16.0,33.0,depth));
        float alpha=visible*(.046+.56*shafts+.118*silk+.24*glint*crest);
        alpha*=mix(1.0,detail,cloth.w);
        gl_FragColor=vec4(tint,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const pieces = environments.map((environment,index) => {
    const geometry = streamGeometry(environment.strands);
    // Include the shader-expanded width in frustum checks.
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += .9;
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = -3 + index * .06;
    mesh.visible = false;
    const entry = { mesh, environment, exposure: 0 };
    mesh.onBeforeRender = () => {
      uniforms.exposure.value = entry.exposure;
      material.uniformsNeedUpdate = true;
    };
    group.add(mesh);
    return entry;
  });
  let detail = 1;
  return {
    group,
    update(time: number, progress: number, x: number, y: number, quality: number, dt: number) {
      detail += (quality-detail)*-Math.expm1(-dt/.42);
      uniforms.phase.value = time;
      uniforms.detail.value = detail;
      uniforms.drift.value.set(x,y);
      for (const piece of pieces) {
        const {in: start,peak,hold,out,exposure} = piece.environment;
        const entry = peak > start ? ease(start,peak,progress) : 1;
        piece.exposure = exposure * entry * (1-ease(hold,out,progress));
        piece.mesh.visible = piece.exposure > .005;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const {mesh} of pieces) mesh.geometry.dispose();
      material.dispose();
    },
  };
}
