import { Color, Vector4 } from 'three';
import { cosmicControls } from './cosmic-controls';

// The five swatches go from graphite to shadow, color body, spectral edge and pale light.
// Transition centers mark where the new palette has equal weight with the preceding one.
const chapters = [
  { name: 'origin', center: 0, width: 0, colors: [0x08090b, 0x171b36, 0x4965ab, 0x8069bd, 0xc9cdd4],
    density: 1.12, glaze: .26, activity: .30 },
  { name: 'body', center: .087, width: .075, colors: [0x061916, 0x0c5049, 0x208d82, 0x68d5bf, 0xc9f1e8],
    density: 1.16, glaze: .48, activity: 1.05 },
  { name: 'mind', center: .267, width: .104, colors: [0x100d22, 0x302459, 0x634aa0, 0xa58cdd, 0xd9ccf6],
    density: 1.17, glaze: .68, activity: 1.07 },
  { name: 'time', center: .420, width: .084, colors: [0x101322, 0x364c80, 0x728bc5, 0xa699ce, 0xd7dfeb],
    density: 1.12, glaze: 1.04, activity: .81 },
  { name: 'bana', center: .585, width: .106, colors: [0x121222, 0x5b6fbc, 0x79cbd8, 0xb19bdd, 0xece7f5],
    density: .96, glaze: .85, activity: 1.04 },
  { name: 'experience', center: .755, width: .109, colors: [0x0d1220, 0x263754, 0x527482, 0x7e8ab5, 0xcdd8e4],
    density: .78, glaze: .47, activity: .61 },
  { name: 'return', center: .891, width: .122, colors: [0x0a0a0c, 0x202127, 0x777b84, 0xa8aeb9, 0xd9dbe0],
    density: 1.06, glaze: .18, activity: .35 },
] as const;

type Lab = readonly [number, number, number];
const swatch = new Color();
const palettes = chapters.map(({ colors }) => colors.map((hex): Lab => {
  const { r, g, b } = swatch.setHex(hex);
  const l = Math.cbrt(.41222147*r + .53633254*g + .05144599*b);
  const m = Math.cbrt(.21190350*r + .68069955*g + .10739696*b);
  const s = Math.cbrt(.08830246*r + .28171884*g + .62997870*b);
  return [.21045426*l + .79361779*m - .00407205*s,
    1.97799850*l - 2.42859221*m + .45059371*s, .02590404*l + .78277177*m - .80867577*s];
}));
const widths = chapters.map((chapter, i) => {
  const earlier = chapter.center - (chapters[i-1]?.center ?? 0);
  const later = (chapters[i+1]?.center ?? 1) - chapter.center;
  return Math.max(.001, Math.min(.5*chapter.width*cosmicControls.chapterTransitionWidth, .48*earlier, .48*later));
});

function colorBetween(target: Color, from: Lab, to: Lab, weight: number) {
  const light = from[0] + (to[0] - from[0])*weight;
  const a = (from[1] + (to[1] - from[1])*weight) * cosmicControls.saturation;
  const b = (from[2] + (to[2] - from[2])*weight) * cosmicControls.saturation;
  const l = (light + .39633778*a + .21580376*b)**3;
  const m = (light - .10556135*a - .06385417*b)**3;
  const s = (light - .08948418*a - 1.29148555*b)**3;
  target.setRGB(Math.max(0,4.07674166*l - 3.30771159*m + .23096993*s),
    Math.max(0,-1.26843800*l + 2.60975740*m - .34131940*s),
    Math.max(0,-.00419609*l - .70341861*m + 1.70761470*s));
}

export type Spectrum = ReturnType<typeof createSpectrum>['uniforms'];

export function createSpectrum() {
  let previous = -1;
  const chromaFloor = { value: new Color() };
  const chromaShadow = { value: new Color() };
  const chromaBody = { value: new Color() };
  const chromaEdge = { value: new Color() };
  const chromaLight = { value: new Color() };
  // Time, film strength, biological emission, localized refraction.
  const chromaMotion = { value: new Vector4() };
  const colors = [chromaFloor, chromaShadow, chromaBody, chromaEdge, chromaLight];
  const uniforms = { chromaFloor, chromaShadow, chromaBody, chromaEdge, chromaLight, chromaMotion };
  let density = 1;
  return {
    uniforms,
    get density() { return density; },
    update(progress: number, time: number, secondary: number) {
      chromaMotion.value.x = time;
      const p = Math.round(progress * 4096) / 4096;
      if (p !== previous) {
        let next = 1;
        while (next < chapters.length - 1 && p >= chapters[next].center + widths[next]) next++;
        const from = chapters[next - 1], to = chapters[next];
        const half = widths[next];
        const t = Math.min(1, Math.max(0, (p - to.center + half) / (2*half)));
        const weight = t*t*(3 - 2*t);
        for (let i = 0; i < colors.length; i++) colorBetween(colors[i].value, palettes[next-1][i], palettes[next][i], weight);
        density = from.density + (to.density - from.density)*weight;
        chromaMotion.value.y = (from.glaze + (to.glaze - from.glaze)*weight) * cosmicControls.iridescence;
        chromaMotion.value.z = (from.activity + (to.activity - from.activity)*weight) * cosmicControls.emission;
        previous = p;
      }
      chromaMotion.value.w = cosmicControls.refraction * (.34 + .66*secondary);
    },
  };
}

export const spectralUniforms = /* glsl */`
  uniform vec3 chromaFloor, chromaShadow, chromaBody, chromaEdge, chromaLight;
  uniform vec4 chromaMotion;
`;

export const thinFilm = /* glsl */`
  vec3 spectralFilm(float facing, float thickness, float travel, vec3 body, vec3 edge, vec3 light) {
    // One refracted ray through a dielectric film. Wavelengths and thickness are in nm.
    float throughFilm = sqrt(.561 + .439 * facing * facing);
    vec3 band = .5 + .5 * cos((18.975 * thickness * throughFilm) / vec3(658., 540., 458.) + travel);
    vec3 reflected = mix(body, edge, band.b);
    reflected *= .48 + .71 * band;
    return mix(reflected, light, .16 + .22 * facing);
  }
`;
