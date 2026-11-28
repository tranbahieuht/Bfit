import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, PlaneGeometry, Points, ShaderMaterial,
} from 'three';
import { bezier, randomSequence, v } from './geometry';
import { ease, heroFraming } from './camera';

type Position = [number, number, number];
type Fold = { points: [Position, Position, Position, Position]; spread: number; silver: number; depth: number };

// The curved folds at opposite corners frame the mark the way the supplied brand art does.
const folds: Fold[] = [
  { points: [[-1.21,-.15,0],[-.88,.19,.23],[-.79,.89,.14],[-.02,1.23,0]], spread: .27, silver: .96, depth: 7.6 },
  { points: [[-1.22,.05,0],[-.83,.26,-.06],[-.72,.80,.11],[-.34,1.20,0]], spread: .095, silver: .50, depth: 7.9 },
  { points: [[-1.17,.44,0],[-.85,.45,.10],[-.68,.86,.25],[-.47,1.25,0]], spread: .20, silver: .32, depth: 8.6 },
  { points: [[.10,-1.20,0],[.48,-.99,-.08],[.86,-.67,.23],[1.25,-.30,0]], spread: .23, silver: .79, depth: 7.8 },
  { points: [[.41,-1.24,0],[.76,-1.16,.10],[.86,-.56,.24],[1.27,-.44,0]], spread: .13, silver: .51, depth: 8.1 },
  { points: [[.00,-1.21,0],[.48,-1.09,.08],[.90,-.73,.05],[1.21,-.74,0]], spread: .16, silver: .30, depth: 8.8 },
];

function foldedGeometry(fold: Fold) {
  const [start, left, right, end] = fold.points;
  const center = bezier(v(...start), v(...left), v(...right), v(...end));
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const rows = 72;
  const width = 12;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const point = center.getPoint(t);
    const tangent = center.getTangent(t);
    const breadth = fold.spread * (.56 + .44 * Math.sin(t * Math.PI));
    for (let j = 0; j <= width; j++) {
      const s = j / width;
      const bend = (s - .5) * breadth;
      positions.push(point.x - tangent.y * bend, point.y + tangent.x * bend,
        point.z + .24 * Math.sin(Math.PI * s) * Math.sin(t * Math.PI));
      uv.push(t, s);
      if (i === rows || j === width) continue;
      const k = i * (width + 1) + j;
      indices.push(k,k + 1,k + width + 1,k + 1,k + width + 2,k + width + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

const foldingVertex = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;

const foldingFragment = `
  uniform float presence;
  uniform float weight;
  uniform float time;
  varying vec2 coord;
  float lightBand(float value,float center,float width) {
    float p = (value-center)/width;
    return exp(-p*p);
  }
  void main() {
    float t = coord.x;
    float s = coord.y;
    float bank = .38 + .085 * sin(5.7*t + weight);
    float wave = .72 + .28 * cos(t * 7. - time * .31);
    float silk = lightBand(s,bank,.22);
    float broad = lightBand(s,.60,.35);
    float edge = lightBand(s,bank-.093,.017 + .009 * sin(t*4.));
    float seam = lightBand(s,bank-.15,.036);
    float crest = .54 + .049 * sin(time*.38 + weight*4.);
    float peak = lightBand(t,crest,.135);
    float sheen = lightBand(s,bank-.014,.11) * lightBand(t,crest,.19);
    float channels = s * 191. + .7 * sin(t*33.);
    float grain = .93 + .07 * sin(channels) * (1.-smoothstep(.3,1.6,fwidth(channels)));
    float envelope = smoothstep(0.,.13,t) * (1.-smoothstep(.84,1.,t))
      * smoothstep(0.,.12,s) * (1.-smoothstep(.78,1.,s));
    float radiance = (.089 * broad + .183 * silk * grain + (.16 + peak * .68) * edge
      + .13 * peak * seam + sheen * .25) * weight * wave;
    vec3 silver = mix(vec3(.30,.37,.45),vec3(.64,.71,.80),peak * (.36 + .45 * edge));
    gl_FragColor = vec4(silver,radiance * envelope * presence);
    #include <colorspace_fragment>
  }`;

function edgeFolds() {
  const cluster = new Group();
  const meshes = folds.map((fold) => {
    const material = new ShaderMaterial({
      uniforms: { presence: { value: 0 }, weight: { value: fold.silver }, time: { value: 0 } },
      transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: foldingVertex, fragmentShader: foldingFragment,
    });
    const mesh = new Mesh(foldedGeometry(fold), material);
    mesh.position.z = -fold.depth;
    cluster.add(mesh);
    return mesh;
  });
  return { cluster, meshes };
}

function distantLight(tint = v(.16,.22,.31)) {
  const material = new ShaderMaterial({
    uniforms: { presence: { value: 0 }, time: { value: 0 }, tint: { value:tint } },
    transparent: true, depthWrite: false,
    vertexShader: foldingVertex,
    fragmentShader: `
      uniform float presence;
      uniform float time;
      uniform vec3 tint;
      varying vec2 coord;
      void main() {
        vec2 uv = 2. * coord - 1.;
        vec2 left = (uv - vec2(-.35,.33)) * vec2(1.55,2.05);
        vec2 right = (uv - vec2(.37 + .10 * sin(.11*time),-.05)) * vec2(2.8,1.68);
        float curve = (uv.y + .21 - .31 * uv.x - .17 * uv.x * uv.x) * 5.5;
        float spill = exp(-curve * curve - uv.x * uv.x * .92);
        float glow = .145 * exp(-dot(left,left)) + .12 * exp(-dot(right,right)) + .055 * spill;
        float vignette = (1.-smoothstep(.72,1.,abs(uv.x))) * (1.-smoothstep(.66,1.,abs(uv.y)));
        gl_FragColor = vec4(tint,glow * vignette * presence);
        #include <colorspace_fragment>
      }`,
  });
  const haze = new Mesh(new PlaneGeometry(25, 16), material);
  haze.position.set(.9, .3, -22.1);
  return haze;
}

function airborneMotes(count: number) {
  const roll = randomSequence(111);
  const vertices = [];
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    vertices.push(side * (.30 + roll() * .78), (roll() - .5) * 1.96, -roll() * 6);
    seeds.push(roll(), roll());
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 2));
  const material = new ShaderMaterial({
    uniforms: { presence: { value: 0 }, time: { value: 0 }, ratio: { value: 1 } },
    vertexShader: `
      attribute vec2 seed;
      varying float light;
      uniform float time;
      uniform float ratio;
      void main() {
        vec3 place = position;
        place.xy += vec2(sin(time*.12+seed.x*18.),cos(time*.15+seed.y*21.))*.034;
        vec4 camera = modelViewMatrix * vec4(place,1.);
        gl_Position = projectionMatrix * camera;
        gl_PointSize = ratio * clamp((.72 + 1.64 * seed.x)/max(1., -camera.z*.056), .9,3.2);
        light = (.10 + .23 * seed.y*seed.y) * (.66 + .34*sin(time*.69 + seed.x*29.));
      }`,
    fragmentShader: `
      varying float light;
      uniform float presence;
      void main() {
        vec2 center = gl_PointCoord - .5;
        float falloff = 1. - smoothstep(.035,.5,length(center));
        gl_FragColor = vec4(.38,.47,.61,falloff * light * presence);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const particles = new Points(geometry, material);
  particles.position.z = -8.3;
  return particles;
}

export function atmosphere(count: number) {
  const opening = edgeFolds();
  const closing = edgeFolds();
  closing.cluster.position.z = -91.2;
  const haze = distantLight();
  const deeper = [
    { xyz: [-1.1,.35,-39.5], bounds:[.283,.314,.40,.437], tint:[.16,.17,.19], weight:.73 },
    { xyz: [1.7,.08,-53.4], bounds:[.415,.464,.543,.593], tint:[.17,.17,.18], weight:.57 },
    { xyz: [1.0,.10,-66.7], bounds:[.563,.621,.715,.762], tint:[.14,.16,.19], weight:.64 },
    { xyz: [1.3,.04,-89.8], bounds:[.728,.765,.843,.880], tint:[.12,.14,.17], weight:.47 },
  ].map((config)=>{
    const mesh=distantLight(v(config.tint[0],config.tint[1],config.tint[2]));
    mesh.position.set(config.xyz[0],config.xyz[1],config.xyz[2]);
    return {...config,mesh};
  });
  const motes = airborneMotes(count);
  const group = new Group().add(opening.cluster, closing.cluster, haze, motes, ...deeper.map(({mesh})=>mesh));

  function present(cluster: ReturnType<typeof edgeFolds>, opacity: number, t: number, pointerX: number, entry: number) {
    cluster.cluster.visible = opacity > .002;
    if (!cluster.cluster.visible) return;
    cluster.cluster.position.x = pointerX * .12 - entry * .40;
    cluster.cluster.rotation.z = .04 * entry + .008 * Math.sin(t * .27);
    for (const mesh of cluster.meshes) {
      mesh.material.uniforms.presence.value = opacity;
      mesh.material.uniforms.time.value = t;
    }
  }

  return {
    group,
    resize(aspect: number, ratio: number) {
      const framing = heroFraming(aspect);
      const halfAt = (depth: number) => framing.slope * (framing.distance + depth);
      for (const { meshes } of [opening, closing]) {
        for (const mesh of meshes) {
          const height = halfAt(-mesh.position.z);
          mesh.scale.set(height * aspect, height, 1);
          mesh.position.y = framing.centerY;
        }
      }
      motes.scale.set(halfAt(11) * aspect, halfAt(11), 1);
      motes.material.uniforms.ratio.value = Math.min(ratio, 1.8);
    },
    update(t: number, pointerX: number, entry: number, openingLight: number, bodyLight: number, closingLight: number, progress = 0) {
      present(opening, openingLight, t, pointerX, entry);
      present(closing, closingLight, t, .55 * pointerX, 0);
      haze.visible = bodyLight > .002;
      haze.material.uniforms.presence.value = bodyLight;
      haze.material.uniforms.time.value = t;
      for(const {mesh,bounds,weight} of deeper){
        const presence=weight*ease(bounds[0],bounds[1],progress)*(1-ease(bounds[2],bounds[3],progress));
        mesh.visible=presence>.003;
        mesh.material.uniforms.presence.value=presence;
        mesh.material.uniforms.time.value=t;
      }
      motes.visible = openingLight > .002;
      motes.material.uniforms.presence.value = .88 * openingLight;
      motes.material.uniforms.time.value = t;
    },
    dispose() {
      for (const mesh of [...opening.meshes, ...closing.meshes, haze, ...deeper.map(({mesh})=>mesh)]) mesh.material.dispose();
    },
  };
}
