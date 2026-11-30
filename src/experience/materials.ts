import {
  AdditiveBlending, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter,
  LinearSRGBColorSpace, MeshPhysicalMaterial, RGBAFormat, DoubleSide, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { cosmicControls } from './cosmic-controls';
import { spectralUniforms, thinFilm, type Spectrum } from './spectrum';

export function lightStudio() {
  const width = 256;
  const height = 128;
  const pixels = new Uint16Array(width * height * 4);
  // Broad cards establish the gradient across the face. Narrow cards catch the bevel.
  const softboxes = [
    [.677, .651, .112, .057, 2.37, .95, 1.0, 1.09],
    [.808, .486, .046, .021, 1.63, .80, .94, 1.21],
    [.922, .623, .114, .091, .66, 1.03, .93, 1.10],
    [.429, .580, .082, .035, 1.76, 1.02, 1.0, .95],
    [.193, .401, .118, .093, .99, .89, .99, 1.10],
    [.720, .348, .144, .043, .42, .97, 1.01, 1.05],
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = .014 + .025 * y / height;
      let red = value, green = value, blue = value;
      for (const [cx, cy, sx, sy, brightness, r, g, b] of softboxes) {
        const u = Math.abs(x / width - cx);
        const dx = Math.min(u, 1 - u) / sx;
        const dy = (y / height - cy) / sy;
        value = brightness * Math.exp(-(dx * dx + dy * dy) / 2.1);
        red += value*r;
        green += value*g;
        blue += value*b;
      }
      const i = (y * width + x) * 4;
      pixels[i] = DataUtils.toHalfFloat(red);
      pixels[i + 1] = DataUtils.toHalfFloat(green);
      pixels[i + 2] = DataUtils.toHalfFloat(blue);
      pixels[i + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function satin(titanium: MeshPhysicalMaterial) {
  titanium.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBrush;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrush = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBrush;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 grainUV = vec2(vBrush.x * 128.0 + vBrush.z * 19.0, vBrush.y * 192.0);
        vec2 grainCell = floor(grainUV);
        vec2 grainMix = smoothstep(vec2(0.0), vec2(1.0), fract(grainUV));
        vec4 grainSeed = fract(sin(vec4(dot(grainCell, vec2(29.3, 91.7))) +
          vec4(0.0, 29.3, 91.7, 121.0)) * 1973.273);
        float grain = mix(mix(grainSeed.x, grainSeed.y, grainMix.x),
          mix(grainSeed.z, grainSeed.w, grainMix.x), grainMix.y) - .5;
        float resolved = 1.0 - smoothstep(.32, 1.3, length(fwidth(grainUV)));
        roughnessFactor = clamp(roughnessFactor * ${cosmicControls.roughness.toFixed(4)} + grain * resolved * .027, .16, 1.0);`);
  };
  return titanium;
}

type LogoLight = { value: Vector2 };
export type HelixMotion = { value: Vector3 };

export function translucent(material: MeshPhysicalMaterial) {
  material.transparent = true;
  material.forceSinglePass = true;
  material.depthWrite = false;
  return material;
}

export const helixDeformation = /* glsl */`
  uniform vec3 helixMotion;
  mat2 torsion(float depth) {
    float anchored = smoothstep(3.3,6.0,depth) * (1.0-smoothstep(16.8,20.4,depth));
    float angle = .059 * anchored * helixMotion.x * sin(depth*.43 - helixMotion.z*.44 + .7);
    float s = sin(angle), c = cos(angle);
    return mat2(c,-s,s,c);
  }
  vec2 foldedMotion(float z) {
    float depth = -z;
    float anchored = smoothstep(2.85, 5.7, depth) * (1.0 - smoothstep(16.5, 20.7, depth));
    float d = (depth - helixMotion.y) * .55;
    float wake = exp(-d * d);
    float phase = depth * .66 - helixMotion.z * .86;
    return anchored * helixMotion.x * (.47 + .53 * wake)
      * vec2(.031 * sin(phase), .024 * cos(phase * .92 + .46));
  }
  vec2 helixDeflect(vec3 point) {
    vec2 axis = vec2(.70, .04);
    return axis + torsion(-point.z) * (point.xy - axis) + foldedMotion(point.z);
  }
`;

export function spectralCoat(material: MeshPhysicalMaterial, spectrum: Spectrum, family: 'time' | 'core' | 'glass' | 'silver') {
  const base = material.onBeforeCompile;
  const cache = material.customProgramCacheKey();
  const local = family === 'core' || family === 'glass';
  const gain = { time: 1.06, core: .91, glass: .61, silver: .49 }[family];
  material.customProgramCacheKey = () => `${cache}:spectral-${family}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, spectrum);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 coatingPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncoatingPoint = position;');
    const declarations = shader.fragmentShader.includes('uniform vec3 chromaFloor') ? '' : spectralUniforms;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 coatingPoint;
        ${declarations}${thinFilm}`)
      .replace('#include <opaque_fragment>', `
        float filmFacing = abs(dot(normal, normalize(vViewPosition)));
        vec3 filmPoint = coatingPoint * ${local ? 'vec3(2.35, 1.72, 2.21)' : 'vec3(.96, 1.57, .79)'};
        float filmCurrent = filmPoint.x + filmPoint.z - chromaMotion.x * .32;
        float filmThickness = 316.0 + 71.0 * sin(filmPoint.y + .48 * sin(filmCurrent));
        float filmCrest = .5 + .5*sin(filmCurrent + .55*sin(filmPoint.y*1.28));
        float filmRim = 1.0 - smoothstep(.13,.90,filmFacing);
        vec3 filmColor = spectralFilm(filmFacing, filmThickness, filmCurrent * .41, chromaBody, chromaEdge, chromaLight);
        float reflectionPlane = .5 + .5*sin(filmPoint.x*.83 - filmPoint.y*.93 + .86*sin(filmPoint.z));
        float studioBand = smoothstep(.21, .83, reflectionPlane);
        float filmMask = (.31 + .69 * filmRim) * (.29 + .71 * filmCrest * filmCrest) * chromaMotion.y;
        float silverLight = dot(outgoingLight, vec3(.2126,.7152,.0722));
        vec3 colorBand = mix(mix(chromaShadow,chromaBody,reflectionPlane), chromaEdge, studioBand*.72);
        vec3 studioTint = mix(colorBand, filmColor, filmRim*.59);
        float filmLuma = max(.07, dot(studioTint,vec3(.2126,.7152,.0722)));
        float faceReflection = studioBand * smoothstep(.04,.24,silverLight) * ${local ? '.71' : '.64'} * chromaMotion.y;
        float spread = min(.78, (faceReflection + filmMask) * ${(gain*cosmicControls.reflection).toFixed(4)});
        outgoingLight = mix(outgoingLight, studioTint * (silverLight / filmLuma), spread);
        outgoingLight += filmColor * filmMask * (.24 + .31 * min(1.35,silverLight));
        ${family === 'glass' ? `
          float ray = filmCurrent + filmPoint.y - (1.0-filmFacing) * chromaMotion.w;
          float caustic = pow(.5+.5*cos(ray*2.1 + .7*sin(ray)), 8.0);
          outgoingLight += mix(chromaBody,chromaLight,caustic*.44) * (.027 + .19*caustic*filmRim) * chromaMotion.y;
        ` : ''}
        #include <opaque_fragment>`);
  };
  return material;
}

function sculptureFinish(material: MeshPhysicalMaterial, light: LogoLight) {
  const applySatin = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'bfit-logo-foil';
  material.onBeforeCompile = (shader, renderer) => {
    applySatin(shader, renderer);
    shader.uniforms.foilLight = light;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 foilCoordinates;\nvarying vec4 foilSurface;\nuniform vec2 foilLight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        foilSurface = foilCoordinates;
        float seal = sin(foilCoordinates.x * 3.14159265) * sin(foilCoordinates.y * 3.14159265);
        float rest = 1.0 - smoothstep(.06,.37,foilLight.x);
        float breath = .67 * sin(foilLight.y * .83 + foilCoordinates.x * 5.3)
          + .33 * sin(foilLight.y * 1.27 - foilCoordinates.x * 8.1);
        transformed.z += seal * rest * breath * .011;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 foilSurface;
        uniform vec2 foilLight;
        float satinFalloff(float x, float center, float width) {
          float d = (x - center) / width;
          return exp(-d * d);
        }`)
      .replace('#include <opaque_fragment>', `
        float lengthwise = foilSurface.x;
        float across = foilSurface.y;
        float front = smoothstep(-.015, .17, foilSurface.z);
        float heel = foilSurface.w;
        float travel = foilLight.x;
        float shimmer = sin(foilLight.y * .84 + lengthwise * 3.8) * (1.0 - travel);
        float crownGlint = satinFalloff(lengthwise, .779 - .17 * travel + .016 * shimmer, .069)
          * satinFalloff(across, .79 - .12 * travel, .29);
        float heelGlint = satinFalloff(lengthwise, .331 + .16 * travel + .011 * shimmer, .105)
          * satinFalloff(across, .41, .35);
        float reflectedCard = mix(crownGlint, heelGlint, heel);
        float focus = mix(
          satinFalloff(lengthwise, .781 - .17 * travel, .043) * satinFalloff(across, .89 - .08 * travel, .16),
          satinFalloff(lengthwise, .331 + .16 * travel, .061) * satinFalloff(across, .27, .20), heel);
        float lip = max(satinFalloff(across, .017, .029), .7 * satinFalloff(across, .969, .028));
        float outerArc = mix(
          .82 * satinFalloff(lengthwise, .251, .19) + .56 * satinFalloff(lengthwise, .69, .17),
          .85 * satinFalloff(lengthwise, .35, .28) + .28 * satinFalloff(lengthwise, .78, .2), heel);
        float cool = mix(.49, .78, reflectedCard);
        vec3 metal = outgoingLight * vec3(cool * .86, cool * .93, cool * 1.035);
        float wake = smoothstep(.10,.52,foilLight.y) * (1.0 - smoothstep(1.55,2.45,foilLight.y)) * (1.0 - travel);
        float sweep = wake * satinFalloff(lengthwise, mix(.04,.97,smoothstep(.16,2.25,foilLight.y)), .071);
        float highlight = reflectedCard * (.55 + .20 * travel) + focus * .93 + lip * (outerArc * .36 + sweep * .41);
        float machine = across * 223.0 + .17 * sin(lengthwise * 23.0 + across * 7.0);
        float micro = .60 * sin(machine) + .40 * sin(machine * 1.731 + .5 * sin(lengthwise * 17.0));
        float visibility = (1.0 - smoothstep(.36,1.74,fwidth(machine))) * reflectedCard;
        float bevel = satinFalloff(across,.064,.012) + .76 * satinFalloff(across,.913,.015);
        float edgeFinish = outerArc * bevel * (.075 + .045 * sin(lengthwise * 19.0));
        metal += vec3(.74, .83, .98) * (highlight + edgeFinish);
        metal *= 1.0 + micro * visibility * .041;
        outgoingLight = mix(outgoingLight * vec3(.74,.8,.9), metal, front);
        #include <opaque_fragment>`);
  };
  return material;
}

function nodeRadiance(light: LogoLight) {
  return new ShaderMaterial({
    uniforms: { foilLight: light },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      attribute float sparkPhase;
      varying vec2 field;
      varying float phase;
      void main() {
        field = uv * 2.0 - 1.0;
        phase = sparkPhase;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 field;
      varying float phase;
      uniform vec2 foilLight;
      void main() {
        vec2 q = field;
        float d = length(q);
        float primary = exp(-dot(q,q) * 8.0);
        float core = exp(-dot(q,q) * 34.0);
        float edge = step(1.25, phase);
        float a = .56 + phase * .69;
        vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
        float rays = exp(-abs(r.x) * 31.0 - abs(r.y) * 3.9)
          + .67 * exp(-abs(r.y) * 40.0 - abs(r.x) * 3.5);
        vec2 shard = mat2(.88,.475,-.475,.88) * r;
        float smallRays = exp(-abs(shard.x) * 67.0 - abs(shard.y) * 6.2)
          + .51 * exp(-abs(shard.y) * 74.0 - abs(shard.x) * 7.6);
        float breath = .88 + .12 * sin(foilLight.y * 1.63 + phase * 5.0);
        float offset = (foilLight.x - phase * .52 - .12) * 4.0;
        float pass = exp(-offset * offset);
        float optic = mix(primary * .17 + core * .28 + rays * .32 + smallRays * .145,
          primary * .31 + core * .14 + rays * .065, edge);
        float opacity = optic * (1.0 - smoothstep(.74, 1.0, d)) * (breath + pass * foilLight.x * .6);
        gl_FragColor = vec4(.89, .90, .92, opacity * .41);
      }`,
  });
}

export function livingHelix(
  material: MeshPhysicalMaterial, motion: HelixMotion, reflex: number,
  spectrum: Spectrum,
  stageLight?: { value: number },
  growth?: { value: number },
  taper = false,
) {
  const onBeforeCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () => `bfit-helix-${reflex}-${taper}`;
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile(shader, renderer);
    shader.uniforms.helixMotion = motion;
    Object.assign(shader.uniforms, spectrum);
    shader.uniforms.helixReflex = { value: reflex };
    shader.uniforms.dnaLight = stageLight ?? { value: 1 };
    shader.uniforms.dnaGrowth = growth ?? { value: 100 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying float helixDepth, helixSide;
        ${taper ? 'attribute vec3 _dna_center; uniform float dnaGrowth;' : ''}
        ${helixDeformation}`)
      .replace('#include <morphnormal_vertex>', `#include <morphnormal_vertex>
        vec2 bend = (foldedMotion(position.z + .04) - foldedMotion(position.z - .04)) * 12.5;
        objectNormal.xy = torsion(-position.z) * objectNormal.xy;
        objectNormal.z -= dot(objectNormal.xy, bend);`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        helixDepth = -transformed.z;
        helixSide = transformed.x - .70;
        ${taper ? 'transformed += _dna_center * (1.0 - smoothstep(0.0, .73, dnaGrowth - helixDepth));' : ''}
        transformed.xy = helixDeflect(transformed);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 helixMotion;
        uniform float helixReflex;
        uniform float dnaLight;
        uniform float dnaGrowth;
        varying float helixDepth, helixSide;
        ${spectralUniforms}`)
      .replace('#include <opaque_fragment>', `
        float revealDistance = dnaGrowth - helixDepth;
        if (revealDistance < 0.0) discard;
        float leader = (helixDepth - helixMotion.y) * .62;
        float tail = (helixDepth - helixMotion.y + 1.51) * .34;
        float crestWave = (exp(-leader * leader) + .33 * exp(-tail * tail)) * helixMotion.x;
        float contour = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        float grazing = smoothstep(.27,.78,contour);
        outgoingLight *= 1.0 + crestWave * (.11 + .41 * grazing) * helixReflex;
        float current = helixDepth*.64 - chromaMotion.x*.74;
        float lead = .5 + .5*cos(current + sin(helixSide*2.6));
        float flow = lead*lead*lead*lead;
        float pathway = smoothstep(.06,.33,abs(helixSide));
        float bio = (.25 + .57*flow + .37*crestWave) * (.39 + .61*grazing) * (.59 + .41*pathway);
        vec3 lumen = mix(chromaBody,chromaEdge,.56 + .27*sin(current*.55));
        vec3 reflectionDye = mix(vec3(.62,.90,.94), vec3(.84,1.0,1.0), flow);
        outgoingLight *= mix(vec3(1.0), reflectionDye, min(.88, helixReflex * chromaMotion.z * 1.5));
        outgoingLight += lumen * bio * chromaMotion.z * (.35 + .43*helixReflex);
        float form = smoothstep(0.0, .83, revealDistance);
        outgoingLight *= dnaLight * form;
        diffuseColor.a *= form * (.49 + .51*smoothstep(.07,.72,contour));
        #include <opaque_fragment>`);
  };
  return material;
}

export function materials(
  logoLight: LogoLight,
  helixMotion: HelixMotion,
  spectrum: Spectrum,
) {
  const titanium = satin(new MeshPhysicalMaterial({
    color: 0xbcbcbc, metalness: .93, roughness: .35,
    clearcoat: .08, side: DoubleSide, envMapIntensity: .53,
  }));
  const sculpture = sculptureFinish(satin(new MeshPhysicalMaterial({
    color: 0xbdbdbd, metalness: .97, roughness: .32,
    clearcoat: .12, clearcoatRoughness: .31, side: DoubleSide, envMapIntensity: 1.07,
  })), logoLight);
  const lamella = livingHelix(translucent(satin(new MeshPhysicalMaterial({
    color: 0x76abae, metalness: .16, roughness: .29,
    clearcoat: .34, clearcoatRoughness: .28, side: DoubleSide, envMapIntensity: .66,
  }))), helixMotion, .94, spectrum);
  const membrane = livingHelix(translucent(new MeshPhysicalMaterial({ color: 0x779dad, metalness: .06, roughness: .34,
    clearcoat: .20, side: DoubleSide, envMapIntensity: .58 })), helixMotion, .67, spectrum);
  const nickel = new MeshPhysicalMaterial({
    color: 0xe3eaf6, metalness: .39, roughness: .25, envMapIntensity: 1.41,
    emissive: 0xa5b4ca, emissiveIntensity: .11, clearcoat: .66, clearcoatRoughness: .2,
  });
  const threads = new MeshPhysicalMaterial({
    color: 0x849099, metalness: .59, roughness: .44, side: DoubleSide,
    envMapIntensity: .64, emissive: 0x626f80, emissiveIntensity: .21,
  });
  const fineThreads = new MeshPhysicalMaterial({
    color: 0x505761, metalness: .65, roughness: .54, side: DoubleSide,
    envMapIntensity: .56, emissive: 0x454b58, emissiveIntensity: .095,
  });
  const pearl = new MeshPhysicalMaterial({
    color: 0xa3a19e, metalness: .12, roughness: .48, envMapIntensity: .81,
    emissive: 0x8c8985, emissiveIntensity: .052, sheen: .40, sheenColor: 0xd1ceca, sheenRoughness: .6,
  });
  const openingThreads = threads.clone();
  openingThreads.setValues({
    color: 0x898784, metalness: .42, roughness: .53, emissive: 0x77736f, emissiveIntensity: .11,
  });
  const openingFineThreads = fineThreads.clone();
  openingFineThreads.setValues({
    color: 0x686764, emissive: 0x5f5c58, emissiveIntensity: .073,
  });
  const graphite = new MeshPhysicalMaterial({ color: 0x6c747f, side: DoubleSide, roughness: .43, metalness: .82, envMapIntensity: 1.22 });
  const fiber = new MeshPhysicalMaterial({ color: 0x9ba4b1, side: DoubleSide, metalness: .6, roughness: .53, emissive: 0x161c26, emissiveIntensity: .37 });
  const synapse = new MeshPhysicalMaterial({ color: 0xe6eaf1, roughness: .35, metalness: .36, emissive: 0x5d6572, emissiveIntensity: .34 });
  return { titanium, sculpture, lamella, membrane, nickel, threads, fineThreads, pearl, openingThreads,
    openingFineThreads, corona: nodeRadiance(logoLight), graphite, fiber, synapse };
}

export type Palette = ReturnType<typeof materials>;
