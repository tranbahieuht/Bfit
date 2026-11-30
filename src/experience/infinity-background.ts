import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, Points, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { randomSequence, TAU } from './geometry';
import { ease } from './camera';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';
import { spectralUniforms, type Spectrum } from './spectrum';

type Orbit = {
  depth: number;
  radius: number;
  height: number;
  inclination: number;
  curl: number;
  x: number;
  y: number;
};

const distant: Orbit = { depth: -24.6, radius: 10.5, height: 4.6, inclination: -.34, curl: 3.8, x: -.65, y: .44 };
const nearer: Orbit = { depth: -12.5, radius: 6.65, height: 3.7, inclination: .31, curl: 2.35, x: .09, y: -.14 };

function infinityPoint(orbit: Orbit, angle: number, scale: number, target: Vector3) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const x = scale * orbit.radius * sine / (1 + .42 * cosine * cosine);
  const y = scale * orbit.height * sine * cosine / (1 + .56 * cosine * cosine);
  const bank = Math.sin(orbit.inclination), level = Math.cos(orbit.inclination);
  return target.set(orbit.x + x * level - y * bank, orbit.y + x * bank + y * level,
    orbit.depth + orbit.curl * cosine + .56 * Math.sin(2 * angle) + .23 * x);
}

function foldGeometry() {
  const position: number[] = [];
  const surface: number[] = [];
  const indices: number[] = [];
  const center = new Vector3();
  const tangent = new Vector3();
  const steps = 144;
  const bands = [
    { orbit: distant, scale: 1.03, width: 2.90, light: .58, offset: .0 },
    { orbit: distant, scale: .88, width: .048, light: .44, offset: .36 },
    { orbit: distant, scale: 1.13, width: .040, light: .31, offset: .42 },
    { orbit: nearer, scale: 1, width: 1.66, light: .82, offset: 0 },
    { orbit: nearer, scale: 1.08, width: .041, light: .64, offset: .22 },
    { orbit: nearer, scale: .88, width: .029, light: .43, offset: -.17 },
  ];

  for (const band of bands) {
    const isVeil = band.width > 1;
    const crossSteps = isVeil ? 10 : 2;
    const stride = crossSteps + 1;
    const first = position.length / 3;
    for (let row = 0; row <= steps; row++) {
      const phase = row / steps;
      const angle = phase * TAU;
      infinityPoint(band.orbit, angle, band.scale, center);
      infinityPoint(band.orbit, angle + .001, band.scale, tangent).sub(center);
      const length = Math.hypot(tangent.x, tangent.y);
      const acrossX = -tangent.y / length, acrossY = tangent.x / length;
      const taper = .25 + .75 * Math.sin(angle) ** 2;
      for (let col = 0; col <= crossSteps; col++) {
        const s = col / crossSteps;
        const edge = (s - .5) * band.width * taper;
        const bank = isVeil ? .42 * band.width * taper * Math.sin(s * Math.PI + .42) * Math.cos(angle + .67) : 0;
        position.push(center.x + edge * acrossX, center.y + edge * acrossY, center.z + bank + band.offset);
        surface.push(phase, s, band.light, isVeil ? 1 : 0);
        if (row === steps || col === crossSteps) continue;
        const i = first + row * stride + col;
        indices.push(i, i + stride, i + 1, i + stride, i + stride + 1, i + 1);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('fold', new Float32BufferAttribute(surface, 4));
  geometry.setIndex(indices);
  return geometry;
}

function foldedSpace(spectrum: Spectrum) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    uniforms: { ...spectrum, presence: { value: 0 }, time: { value: 0 }, pointer: { value: new Vector2() },
      complexity: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec4 fold;
      uniform float time;
      uniform vec2 pointer;
      varying vec4 surface;
      varying vec3 eyePoint;
      void main() {
        surface = fold;
        vec3 p = position;
        float depth = smoothstep(6.0, 30.0, -p.z);
        float wave = p.x * .39 + p.z * .15 + time * .074;
        p.xy += pointer * (.34 - .20 * depth);
        p.y += .14 * sin(wave) + .06 * cos(time * .119 + p.x * .79);
        p.z += .24 * cos(wave + p.y * .46);
        vec4 eye = modelViewMatrix * vec4(p, 1.0);
        eyePoint = eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      uniform float presence, time, complexity;
      varying vec4 surface;
      varying vec3 eyePoint;
      ${spectralUniforms}
      float bell(float x) { return exp(-x*x); }
      void main() {
        float phase = surface.x * 6.2831853;
        float across = surface.y;
        float wing = .52 + .48 * sin(phase * 2.0 + .79);
        float shade = .42 + .58 * wing;
        float falloff = smoothstep(.0, .28, across) * (1.0 - smoothstep(.72, 1.0, across));
        float distance = -eyePoint.z;
        float depth = smoothstep(1.2, 4.2, distance) * (1.0 - .63 * smoothstep(14.0, 43.0, distance));
        float highlight = .29 + .21*wing;
        float colorBand = .50 + .50*sin(phase + across*3.0);
        float coverage = .15 * (.34 + .66 * wing);
        if (surface.w > .5) {
          vec3 inward = normalize(cross(dFdx(eyePoint), dFdy(eyePoint)));
          float grazing = 1.0 - abs(dot(inward, normalize(eyePoint)));
          float crest = .43 + .15 * sin(phase + time * .11);
          float lip = bell((across - crest) / .155);
          float bank = bell((across - crest - .20) / .27);
          float winding = .83 + .17 * cos(phase * 3.0 - time * .19);
          highlight = mix(.07, .52, lip * (.63 + .37 * grazing));
          colorBand = .50 + .50*sin(phase + across * 4.9 + grazing * .8 * chromaMotion.w);
          coverage = (.069 * bank + .27 * lip * shade) * winding * (.68 + .32 * sin(phase + .66));
        } else coverage *= complexity;
        vec3 light = mix(mix(chromaBody, chromaEdge, colorBand), chromaLight, highlight);
        gl_FragColor = vec4(light, falloff * coverage * depth * surface.z * presence);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(foldGeometry(), material);
  mesh.renderOrder = -9;
  return mesh;
}

const locations = [
  // World translation, scale, bank, influence window, strength.
  { xyz: [0, .06, 0], scale: 1, bank: -.06, range: [-.02, 0, .061, .144], light: 1.0 },
  { xyz: [.93, -.17, -18.5], scale: .69, bank: .46, range: [.049,.111,.220,.321], light: .63 },
  { xyz: [-.53, .57, -31.4], scale: .83, bank: -.55, range: [.213,.296,.393,.492], light: .78 },
  { xyz: [1.55, .17, -45.7], scale: .90, bank: .22, range: [.354,.439,.536,.634], light: 1.22 },
  { xyz: [1.14, .14, -57.9], scale: .73, bank: -.57, range: [.515,.603,.691,.777], light: .87 },
  { xyz: [1.02, -.07, -77.0], scale: .86, bank: .15, range: [.704,.794,.857,.915], light: .67 },
  { xyz: [1.61, .02, -90.6], scale: .94, bank: -.17, range: [.816,.899,.948,.992], light: 1.09 },
] as const;

function dustField(spectrum: Spectrum) {
  const roll = randomSequence(1829);
  const position: number[] = [];
  const seeds: number[] = [];
  // Interleave each bank so all regions keep coverage when the draw range is reduced.
  for (let i = 0; i < cosmicControls.dustPerBank; i++) {
    for (let j = 0; j < 10; j++) {
      const theta = roll() * TAU;
      const density = .67 + .98 * roll();
      const depth = j === 0 ? 1.4 - 10.6 * roll() : -10.5 * j - 6.8 * roll();
      const radius = j === 0 && i % 4 === 0 ? 1.7 : 4.6;
      position.push(Math.cos(theta) * density * radius + .6 * Math.sin(j * 2.2),
        Math.sin(theta) * density * 2.12 + .37 * Math.cos(j * 1.9), depth);
      seeds.push(roll(), roll());
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 2));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...spectrum, presence: { value: 0 }, time: { value: 0 }, ratio: { value: 1 }, pointer: { value: new Vector2() },
      speed: { value: cosmicControls.dustSpeed } },
    vertexShader: /* glsl */`
      attribute vec2 seed;
      uniform float time, ratio, speed;
      uniform vec2 pointer;
      varying float light, focus, hue;
      void main() {
        vec3 p = position;
        float phase = seed.x * 6.283 + time * speed * (.62 + .89 * seed.y);
        float stream = p.z * .31 + time * speed * .72;
        p.xy += vec2(.37,.19) * vec2(cos(phase),sin(phase*.76));
        p.xy += vec2(.31*sin(.51*p.y + stream), .20*cos(.51*p.x - stream));
        p.z += .45 * sin(phase + .5);
        vec4 eye = modelViewMatrix * vec4(p, 1.0);
        float depth = -eye.z;
        p.xy += pointer * (.20 - .15 * smoothstep(2.0, 30.0, depth));
        eye = modelViewMatrix * vec4(p, 1.0);
        float near = 1.0 - smoothstep(3.5, 10.0, depth);
        float focusDistance = (depth - 11.0) * .085;
        focus = exp(-focusDistance * focusDistance);
        hue = fract(seed.x * 2.31 + .13 * sin(phase));
        light = (.09 + .33 * seed.y * seed.y) * smoothstep(1.4, 5.8, depth)
          * (1.0 - smoothstep(19.0, 40.0, depth)) * (.68 + .32 * focus);
        gl_PointSize = max(1.0, ratio * (1.35 + 1.27 * seed.x + 1.6 * near));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      uniform float presence;
      varying float light, focus, hue;
      ${spectralUniforms}
      void main() {
        vec2 q = (gl_PointCoord - .5) * 2.0;
        float softness = exp(-(4.6 - 1.6*focus) * dot(q,q)) * (1.0 - smoothstep(.31, 1.0, length(q)));
        vec3 tint = mix(mix(chromaBody, chromaEdge, hue), chromaLight, .32 + .52*focus);
        gl_FragColor = vec4(tint, softness * presence * light);
        #include <colorspace_fragment>
      }`,
  });
  return new Points(geometry, material);
}

export function cosmicField(spectrum: Spectrum) {
  const template = foldedSpace(spectrum);
  const dust = dustField(spectrum);
  const group = new Group().add(dust);
  const uniforms = template.material.uniforms;
  const stations = locations.map((location, index) => {
    const mesh = index === 0 ? template : new Mesh(template.geometry, template.material);
    const station = { mesh, location, light: 0 };
    mesh.renderOrder = template.renderOrder;
    const [x, y, z] = location.xyz;
    mesh.position.set(x, y, z);
    mesh.onBeforeRender = () => {
      uniforms.presence.value = station.light;
      mesh.material.uniformsNeedUpdate = true;
    };
    group.add(mesh);
    return station;
  });
  let portraitWidth = 1;

  return {
    group,
    resize(aspect: number, ratio: number, mode: CosmicQuality) {
      portraitWidth = Math.min(1, .37 + .63 * aspect);
      dust.material.uniforms.ratio.value = Math.min(ratio, 1.8);
      dust.geometry.setDrawRange(0, Math.round(cosmicControls.dustPerBank * mode.dust) * 10);
      uniforms.complexity.value = mode.secondary;
    },
    update(t: number, progress: number, x: number, y: number, entrance: number) {
      uniforms.time.value = t;
      uniforms.pointer.value.set(x, -y);
      for (let i = 0; i < stations.length; i++) {
        const station = stations[i];
        const { mesh, location } = station;
        const [start, into, out, end] = location.range;
        station.light = entrance * location.light * ease(start, into, progress) * (1 - ease(out, end, progress));
        mesh.visible = station.light > .006;
        if (!mesh.visible) continue;
        mesh.scale.set(location.scale * portraitWidth, location.scale, location.scale);
        mesh.rotation.z = location.bank + .037 * Math.sin(t * (.085 + i * .013) + i * 1.98);
      }
      const dustLight = entrance * (1 - .88 * ease(.927, .973, progress));
      dust.visible = dustLight > .002;
      dust.material.uniforms.presence.value = dustLight;
      dust.material.uniforms.time.value = t;
      dust.material.uniforms.pointer.value.set(x, -y);
    },
    dispose() {
      // Remove the shared geometries from the general world traversal before disposing them once.
      group.removeFromParent();
      template.geometry.dispose();
      template.material.dispose();
      dust.geometry.dispose();
      dust.material.dispose();
    },
  };
}
