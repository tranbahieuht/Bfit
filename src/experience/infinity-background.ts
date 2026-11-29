import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Matrix3, Mesh, PlaneGeometry, Points, ShaderMaterial,
  Vector2, Vector3, type PerspectiveCamera,
} from 'three';
import { randomSequence, TAU } from './geometry';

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

function foldedSpace() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    uniforms: { presence: { value: 0 }, time: { value: 0 }, pointer: { value: new Vector2() } },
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
      uniform float presence, time;
      varying vec4 surface;
      varying vec3 eyePoint;
      float bell(float x) { return exp(-x*x); }
      void main() {
        float phase = surface.x * 6.2831853;
        float across = surface.y;
        float wing = .52 + .48 * sin(phase * 2.0 + .79);
        float shade = .42 + .58 * wing;
        float falloff = smoothstep(.0, .28, across) * (1.0 - smoothstep(.72, 1.0, across));
        float distance = -eyePoint.z;
        float depth = 1.0 - .52 * smoothstep(14.0, 43.0, distance);
        float silver = .34;
        float coverage = .13 * (.34 + .66 * wing);
        if (surface.w > .5) {
          vec3 inward = normalize(cross(dFdx(eyePoint), dFdy(eyePoint)));
          float grazing = 1.0 - abs(dot(inward, normalize(eyePoint)));
          float crest = .47 + .12 * sin(phase + time * .09);
          float lip = bell((across - crest) / .18);
          float bank = bell((across - crest - .18) / .26);
          silver = mix(.19, .51, lip * (.71 + .29 * grazing));
          coverage = (.049 * bank + .19 * lip * shade) * (.68 + .32 * sin(phase + .66));
        }
        gl_FragColor = vec4(vec3(silver), falloff * coverage * depth * surface.z * presence);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(foldGeometry(), material);
  mesh.renderOrder = -9;
  return mesh;
}

function layeredHaze() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      viewBasis: { value: new Matrix3() }, eye: { value: new Vector3() }, lens: { value: new Vector2() },
      pointer: { value: new Vector2() }, presence: { value: 0 }, time: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 uvField;
      void main() {
        uvField = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform mat3 viewBasis;
      uniform vec3 eye;
      uniform vec2 lens, pointer;
      uniform float presence, time;
      varying vec2 uvField;
      float bell(float x) { return exp(-x*x); }
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float mist(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = smoothstep(0.0, 1.0, fract(p));
        float a = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x);
        float b = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x);
        return mix(a, b, f.y);
      }
      vec2 throughPlane(vec3 ray, float z) {
        return eye.xy + ray.xy * ((z - eye.z) / min(-.06, ray.z));
      }
      float oval(vec2 p, vec2 center, vec2 scale) {
        vec2 q = (p - center) * scale;
        return exp(-dot(q,q));
      }
      void main() {
        vec3 ray = viewBasis * vec3((uvField * 2.0 - 1.0) * lens, -1.0);
        vec2 near = throughPlane(ray, -4.0) / vec2(4.25, 2.85) - pointer * .031;
        vec2 middle = throughPlane(ray, -15.0) / vec2(7.4, 4.85) - pointer * .018;
        vec2 far = throughPlane(ray, -30.0) / vec2(10.5, 6.9) - pointer * .008;
        float breath = sin(time * .109) * .057;
        float veil = .63 + .26 * mist(far * vec2(2.7, 4.1) + vec2(.44, time * .017));
        veil += .11 * mist(middle * vec2(5.1, 7.0) - vec2(time * .013, 1.74));

        float center = .106 * oval(near, vec2(.11, .02), vec2(1.67, 1.45));
        float well = .089 * oval(far, vec2(-.38, .16), vec2(1.02, 1.73));
        float furrow = middle.y - .32 * middle.x - .25 * sin(middle.x * 2.87 + .31 + breath);
        float reflected = .081 * bell(furrow / .27) * bell((middle.x - .23) * 1.12);
        float returnVeil = .052 * bell((far.y + .37 + .22 * cos(3.0 * far.x + breath)) / .30)
          * bell((far.x + .34) * 1.26);
        float outerFade = 1.0 - .51 * smoothstep(.29, 1.15, length((uvField - .5) * vec2(1.66, 1.9)));
        float grain = (hash(gl_FragCoord.xy) - .5) * .004;
        float luminance = (.89 + breath) * (center + well + (reflected + returnVeil) * veil);
        gl_FragColor = vec4(vec3(.42), max(0.0, luminance + grain) * outerFade * presence);
        #include <colorspace_fragment>
      }`,
  });
  // The far-plane pass fills only the pixels behind opaque sculpture.
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function quietDust(count: number) {
  const roll = randomSequence(1829);
  const positions: number[] = [];
  const seeds: number[] = [];
  const point = new Vector3();
  for (let i = 0; i < count; i++) {
    const orbit = i % 3 === 0 ? nearer : distant;
    infinityPoint(orbit, roll() * TAU, .79 + .53 * roll(), point);
    positions.push(point.x + (roll() - .5) * 3.8, point.y + (roll() - .5) * 3.9, point.z + 4.6 * (roll() - .5));
    seeds.push(roll(), roll());
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 2));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { presence: { value: 0 }, time: { value: 0 }, ratio: { value: 1 }, pointer: { value: new Vector2() } },
    vertexShader: /* glsl */`
      attribute vec2 seed;
      uniform float time, ratio;
      uniform vec2 pointer;
      varying float light;
      void main() {
        vec3 p = position;
        float phase = seed.x * 6.283 + time * (.084 + .053 * seed.y);
        p.xy += vec2(cos(phase) * .36, sin(phase * .73 + seed.y * 5.0) * .24);
        float depth = smoothstep(8.0, 30.0, -p.z);
        p.xy += pointer * (.31 - .15 * depth);
        vec4 eye = modelViewMatrix * vec4(p, 1.0);
        light = (.042 + .136 * seed.y * seed.y) * (1.0 - .53 * depth);
        gl_PointSize = max(1.0, ratio * (1.6 + .92 * seed.x) * (1.0 - .18 * depth));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      uniform float presence;
      varying float light;
      void main() {
        vec2 q = (gl_PointCoord - .5) * 2.0;
        float softness = exp(-4.1 * dot(q,q)) * (1.0 - smoothstep(.35, 1.0, length(q)));
        gl_FragColor = vec4(vec3(.54), softness * presence * light);
        #include <colorspace_fragment>
      }`,
  });
  return new Points(geometry, material);
}

export function infinityBackground(count: number) {
  const haze = layeredHaze();
  const ribbons = foldedSpace();
  const dust = quietDust(count);
  const group = new Group().add(haze, ribbons, dust);

  return {
    group,
    resize(aspect: number, ratio: number) {
      const width = Math.min(1, .35 + .63 * aspect);
      ribbons.scale.x = dust.scale.x = width;
      dust.material.uniforms.ratio.value = Math.min(ratio, 1.8);
    },
    update(time: number, x: number, y: number, presence: number, camera: PerspectiveCamera) {
      group.visible = presence > .002;
      if (!group.visible) return;
      camera.updateMatrixWorld();
      const lens = camera.projectionMatrix.elements;
      haze.material.uniforms.eye.value.copy(camera.position);
      haze.material.uniforms.viewBasis.value.setFromMatrix4(camera.matrixWorld);
      haze.material.uniforms.lens.value.set(1 / lens[0], 1 / lens[5]);
      for (const mesh of [haze, ribbons, dust]) {
        mesh.material.uniforms.presence.value = presence;
        mesh.material.uniforms.time.value = time;
        mesh.material.uniforms.pointer.value.set(x, -y);
      }
    },
    dispose() {
      haze.material.dispose();
      ribbons.material.dispose();
    },
  };
}
