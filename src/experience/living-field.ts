import { BufferGeometry, Float32BufferAttribute, Group, LineSegments, Points, ShaderMaterial, Vector2, type Vector3 } from 'three';
import { bezier, randomSequence, TAU, v } from './geometry';
import { spectralUniforms, type Spectrum } from './spectrum';

type Route = {
  points: [Vector3, Vector3, Vector3, Vector3];
  kind: 0 | 1 | 2; // Trunk, branch, or orbital arc.
  strength: number;
  seed: number;
  node?: boolean;
};

function openingRoutes(dense: boolean): Route[] {
  const trunks: Route[] = [
    { points: [v(-2.65, .08, -1.06), v(-2.32, .79, -.53), v(-1.76, .93, -.87), v(-.98, .78, -.68)], strength: .97, seed: .18, kind: 0, node: true },
    { points: [v(-2.65, .08, -1.06), v(-2.38, -.48, -.60), v(-1.81, -.69, -.86), v(-1.16, -.50, -.51)], strength: .65, seed: .43, kind: 0 },
    { points: [v(2.30, .61, -1.43), v(2.56, -.32, -1.67), v(1.64, -.56, -1.01), v(.59, -.46, -.78)], strength: .96, seed: .67, kind: 0, node: true },
    { points: [v(2.30, .61, -1.43), v(2.12, 1.10, -1.45), v(1.49, 1.26, -1.19), v(.71, 1.08, -.81)], strength: .60, seed: .81, kind: 0 },
    { points: [v(2.48, -.86, .33), v(2.21, -1.23, .11), v(1.55, -1.32, -.34), v(.99, -1.13, -.67)], strength: .46, seed: .31, kind: 0, node: true },
  ];
  const routes = [...trunks];
  for (const [i, trunk] of trunks.entries()) {
    const path = bezier(...trunk.points);
    for (let j = 0; j < (dense ? 3 : 2); j++) {
      const at = .19 + j * .23;
      const root = path.getPoint(at);
      const direction = path.getTangent(at);
      const side = (i + j) % 2 ? 1 : -1;
      const tip = root.clone().addScaledVector(direction, .37 + .09 * j)
        .add(v(.12 * side, (.29 + j * .064) * side, -.25 - .14 * j));
      routes.push({ points: [root, root.clone().addScaledVector(direction, .19),
        root.clone().lerp(tip, .68).add(v(.055, .07 * side, .12)), tip],
        kind: 1, seed: (trunk.seed + .183 * (j + 1)) % 1, strength: .56 - j * .065 });
    }
  }
  return routes;
}

function banaRoutes(dense: boolean): Route[] {
  const roll = randomSequence(8307);
  const routes: Route[] = [];
  const count = dense ? 14 : 8;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const radius = .57 + roll() * .57;
    const y = (roll() - .5) * 2.57;
    const first = v(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const end = v(Math.cos(angle + 1.56) * .93, -.77 * y, Math.sin(angle + 1.56) * .93);
    const control = first.clone().multiplyScalar(.61).add(v(.14, .28, -.09));
    const path = bezier(first, control, end.clone().multiplyScalar(.36).add(v(-.24, -.20, .18)), end);
    routes.push({ points: [path.v0, path.v1, path.v2, path.v3], kind: 0, strength: .66 + roll() * .31, seed: roll(), node: i % 2 === 0 });
    if (i % 2 === 0) {
      const root = path.getPoint(.39);
      const tip = first.clone().lerp(end, .73).multiplyScalar(1.21).add(v(.07, .27, .24));
      routes.push({ points: [root, root.clone().addScaledVector(path.getTangent(.39), .23), tip.clone().multiplyScalar(.81), tip],
        kind: 1, strength: .63, seed: roll() });
    }
  }
  routes.push(
    { points: [v(.02,-.03,.00), v(1.57,.55,.05), v(-.13,.80,1.14), v(.29, TAU*.67, 0)], kind: 2, strength: .74, seed: .24 },
    { points: [v(.00,.10,.00), v(1.36,-.59,.40), v(.16,.94,.64), v(1.79, TAU*.68, 0)], kind: 2, strength: .63, seed: .63 },
    { points: [v(.00,-.12,-.06), v(.47,1.42,.79), v(1.20,-.11,.31), v(2.45, TAU*.48, 0)], kind: 2, strength: .55, seed: .87 },
  );
  return routes;
}

const motion = /* glsl */`
  uniform float time, presence, pixelRatio;
  uniform vec2 pointer;
  attribute vec3 controlA, controlB, controlC;
  attribute vec4 path; // Position along route, kind, strength, seed.
  varying float brightness;
  varying float routeHue;
  float pulsePosition() {
    float speed = path.y > 1.5 ? .029 : .089;
    return fract(time * (speed + .041 * path.w) + path.w * 2.618);
  }
  vec3 routePosition(float t) {
    vec3 p;
    if (path.y > 1.5) {
      float turn = controlC.x + t * controlC.y + .10 * sin(time * (.072 + .062 * path.w) + 9.0 * path.w);
      p = position + cos(turn) * controlA + sin(turn) * controlB;
      p.yz += vec2(.025, .041) * sin(time * .16 + path.w * 5.0 + turn);
    } else {
      float q = 1.0 - t;
      p = q*q*q*position + 3.0*q*q*t*controlA + 3.0*q*t*t*controlB + t*t*t*controlC;
      // Put adjoining branches in the same displacement field to keep the joints welded.
      float phase = p.x * 1.65 + p.y * .67 - p.z * .55;
      p.xy += vec2(sin(phase + time * .30), cos(phase * 1.57 - time * .21)) * vec2(.028,.040);
      p.z += .034 * sin(phase * .42 + time * .22);
    }
    p.xy += .050 * pointer * (1.0 + p.z * .32);
    return p;
  }
  float aperture(float t) {
    float branchCycle = fract(time * (.027 + path.w * .024) + path.w * 1.618);
    float reach = smoothstep(.05,.37,branchCycle) * (1.0-smoothstep(.69,.99,branchCycle));
    return path.y == 1.0 ? (1.0-smoothstep(reach-.075,reach+.02,t)) * (.66 + .34 * reach) : 1.0;
  }
  float depthLight(vec4 eye) { return pow(.968, max(0.0, -eye.z)); }
`;

function routeGeometry(routes: Route[], subdivisions: number, particles = false) {
  const start: number[] = [], a: number[] = [], b: number[] = [], c: number[] = [], data: number[] = [];
  function vertex(route: Route, coordinate: number) {
    const [p0, p1, p2, p3] = route.points;
    start.push(p0.x,p0.y,p0.z);
    a.push(p1.x,p1.y,p1.z);
    b.push(p2.x,p2.y,p2.z);
    c.push(p3.x,p3.y,p3.z);
    data.push(coordinate, route.kind, route.strength, route.seed);
  }
  for (const route of routes) {
    if (particles) {
      vertex(route, -1);
      if (route.node) vertex(route, 0);
      continue;
    }
    const count = route.kind === 2 ? subdivisions * 3 : subdivisions;
    for (let i = 0; i < count; i++) {
      vertex(route, i / count);
      vertex(route, (i + 1) / count);
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(start, 3))
    .setAttribute('controlA', new Float32BufferAttribute(a, 3))
    .setAttribute('controlB', new Float32BufferAttribute(b, 3))
    .setAttribute('controlC', new Float32BufferAttribute(c, 3))
    .setAttribute('path', new Float32BufferAttribute(data, 4));
}

export function livingField(dense: boolean, opening: boolean, spectrum: Spectrum) {
  const routes = opening ? openingRoutes(dense) : banaRoutes(dense);
  const uniforms = {
    ...spectrum,
    time: { value: 0 }, presence: { value: 0 }, pixelRatio: { value: 1 },
    pointer: { value: new Vector2() },
  };
  const lines = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `${motion}
      void main() {
        float t = path.x;
        vec4 eye = modelViewMatrix * vec4(routePosition(t), 1.0);
        float tail = sin(t * 3.14159);
        float edge = path.y > 1.5 ? pow(max(0.0, tail), .89) : 1.0 - smoothstep(.56, 1.0, t);
        float d = (t - pulsePosition()) * (path.y > 1.5 ? 35.0 : 16.0);
        float signal = exp(-d*d) * (path.y > 1.5 ? .085 : .19);
        routeHue = fract(path.w + .22*t + .17*pulsePosition());
        brightness = depthLight(eye) * presence * path.z * aperture(t) * edge * (.255 + ${opening ? '1.08' : '1.66'}*signal);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying float brightness, routeHue;
      ${spectralUniforms}
      void main() {
        vec3 tint = mix(mix(chromaBody,chromaEdge,routeHue),chromaLight,${opening ? '.64' : '.32'});
        gl_FragColor = vec4(tint, brightness);
        #include <colorspace_fragment>
      }`,
  });
  const markers = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `${motion}
      varying float body;
      void main() {
        body = step(0.0, path.x);
        float t = body > .5 ? 0.0 : pulsePosition();
        vec4 eye = modelViewMatrix * vec4(routePosition(t), 1.0);
        float fade = pow(max(0.0, sin(3.14159 * t)), 1.32);
        float pulse = fade * aperture(t) * (path.y == 1.0 ? .51 : .76);
        routeHue = fract(path.w + .32*pulsePosition());
        brightness = (body > .5 ? .65 + .12 * sin(time * .6 + path.w * 8.0) : pulse)
          * path.z * presence * depthLight(eye);
        float size = (body > .5 ? 7.0 : 4.2) * (path.y > 1.5 ? .69 : 1.0);
        gl_PointSize = clamp(size * 8.1 / max(2.1, -eye.z), 2.0, 9.0) * pixelRatio;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying float brightness, body, routeHue;
      ${spectralUniforms}
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float radius = length(q);
        float disc = 1.0 - smoothstep(.36, .82, radius);
        vec2 facing = q - vec2(-.19, -.21);
        float sheen = exp(-dot(facing, facing) * 5.3);
        float light = mix(.61, .25 + .50 * sheen, body);
        vec3 tint = mix(mix(chromaBody,chromaEdge,routeHue),chromaLight,.23 + .77*sheen);
        gl_FragColor = vec4(tint * light, brightness * disc * (.44 + .56 * sheen));
        #include <colorspace_fragment>
      }`,
  });
  const paths = new LineSegments(routeGeometry(routes, dense ? 24 : 16), lines);
  const nodes = new Points(routeGeometry(routes, 0, true), markers);
  paths.frustumCulled = nodes.frustumCulled = false;
  const group = new Group().add(paths, nodes);
  return {
    group,
    resize(ratio: number) { uniforms.pixelRatio.value = ratio; },
    update(time: number, presence: number, x: number, y: number) {
      group.visible = presence > .004;
      uniforms.time.value = time;
      uniforms.presence.value = presence;
      uniforms.pointer.value.set(x, -y);
    },
    dispose() {
      group.removeFromParent();
      paths.geometry.dispose();
      nodes.geometry.dispose();
      lines.dispose();
      markers.dispose();
    },
  };
}
