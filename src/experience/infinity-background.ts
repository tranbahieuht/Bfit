import { BufferGeometry, Float32BufferAttribute, Group, Points, ShaderMaterial, Vector2 } from 'three';
import { randomSequence, TAU } from './geometry';
import { ease } from './camera';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';
import { spectralUniforms, type Spectrum } from './spectrum';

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
  const dust = dustField(spectrum);
  const group = new Group().add(dust);
  const uniforms = dust.material.uniforms;
  return {
    group,
    resize(ratio: number, mode: CosmicQuality) {
      uniforms.ratio.value = Math.min(ratio, 1.8);
      dust.geometry.setDrawRange(0, Math.round(cosmicControls.dustPerBank * mode.dust) * 10);
    },
    update(t: number, progress: number, x: number, y: number, entrance: number) {
      const light = (.53 + .34 * ease(.055,.164,progress)) * (.04+.96*(1-ease(.919,.979,progress))) * entrance;
      dust.visible = light > .005;
      uniforms.presence.value = light;
      uniforms.time.value = t;
      uniforms.pointer.value.set(x,-y);
    },
    dispose() {
      group.removeFromParent();
      dust.geometry.dispose();
      dust.material.dispose();
    },
  };
}
