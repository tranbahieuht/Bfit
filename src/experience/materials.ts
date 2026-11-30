import {
  AdditiveBlending, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter,
  LinearSRGBColorSpace, MeshPhysicalMaterial, RGBAFormat, DoubleSide, ShaderMaterial, Vector2, Vector3,
} from 'three';

export function lightStudio() {
  const width = 512;
  const height = 256;
  const pixels = new Uint16Array(width * height * 4);
  // Broad cards establish the gradient across the face. Narrow cards catch the bevel.
  const softboxes = [
    [.677, .651, .112, .057, 2.37],
    [.808, .486, .046, .021, 1.63],
    [.922, .623, .114, .091, .66],
    [.429, .580, .082, .035, 1.76],
    [.193, .401, .118, .093, .99],
    [.720, .348, .144, .043, .42],
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = .014 + .025 * y / height;
      for (const [cx, cy, sx, sy, brightness] of softboxes) {
        const u = Math.abs(x / width - cx);
        const dx = Math.min(u, 1 - u) / sx;
        const dy = (y / height - cy) / sy;
        value += brightness * Math.exp(-(dx * dx + dy * dy) / 2.1);
      }
      const i = (y * width + x) * 4;
      pixels[i] = DataUtils.toHalfFloat(value);
      pixels[i + 1] = DataUtils.toHalfFloat(value * .996);
      pixels[i + 2] = DataUtils.toHalfFloat(value * .989);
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
        roughnessFactor = clamp(roughnessFactor + grain * resolved * .027, .16, 1.0);`);
  };
  return titanium;
}

type LogoLight = { value: Vector2 };
export type HelixMotion = { value: Vector3 };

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
  stageLight?: { value: number },
  growth?: { value: number },
  taper = false,
) {
  const onBeforeCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () => `bfit-helix-${reflex}-${taper}`;
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile(shader, renderer);
    shader.uniforms.helixMotion = motion;
    shader.uniforms.helixReflex = { value: reflex };
    shader.uniforms.dnaLight = stageLight ?? { value: 1 };
    shader.uniforms.dnaGrowth = growth ?? { value: 100 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 helixMotion;
        varying float helixDepth;
        ${taper ? 'attribute vec3 _dna_center; uniform float dnaGrowth;' : ''}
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
        }`)
      .replace('#include <morphnormal_vertex>', `#include <morphnormal_vertex>
        vec2 bend = (foldedMotion(position.z + .04) - foldedMotion(position.z - .04)) * 12.5;
        objectNormal.xy = torsion(-position.z) * objectNormal.xy;
        objectNormal.z -= dot(objectNormal.xy, bend);`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        helixDepth = -transformed.z;
        ${taper ? 'transformed += _dna_center * (1.0 - smoothstep(0.0, .73, dnaGrowth - helixDepth));' : ''}
        vec2 axis = vec2(.70, .04);
        transformed.xy = axis + torsion(helixDepth) * (transformed.xy - axis);
        transformed.xy += foldedMotion(transformed.z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 helixMotion;
        uniform float helixReflex;
        uniform float dnaLight;
        uniform float dnaGrowth;
        varying float helixDepth;`)
      .replace('#include <opaque_fragment>', `
        float revealDistance = dnaGrowth - helixDepth;
        if (revealDistance < 0.0) discard;
        float leader = (helixDepth - helixMotion.y) * .62;
        float tail = (helixDepth - helixMotion.y + 1.51) * .34;
        float crestWave = (exp(-leader * leader) + .33 * exp(-tail * tail)) * helixMotion.x;
        float contour = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        float grazing = smoothstep(.27,.78,contour);
        outgoingLight *= 1.0 + crestWave * (.11 + .41 * grazing) * helixReflex;
        outgoingLight += vec3(.62) * crestWave * grazing * (.061 * helixReflex);
        float form = smoothstep(0.0, .83, revealDistance);
        outgoingLight *= dnaLight * form;
        diffuseColor.a *= form;
        #include <opaque_fragment>`);
  };
  return material;
}

export function materials(
  logoLight: LogoLight = { value: new Vector2() },
  helixMotion: HelixMotion = { value: new Vector3() },
) {
  const titanium = satin(new MeshPhysicalMaterial({
    color: 0xbcbcbc, metalness: .93, roughness: .35,
    clearcoat: .08, side: DoubleSide, envMapIntensity: .53,
  }));
  const sculpture = sculptureFinish(satin(new MeshPhysicalMaterial({
    color: 0xbdbdbd, metalness: .97, roughness: .32,
    clearcoat: .12, clearcoatRoughness: .31, side: DoubleSide, envMapIntensity: 1.07,
  })), logoLight);
  const lamella = livingHelix(satin(new MeshPhysicalMaterial({
    color: 0x969595, metalness: .91, roughness: .38,
    clearcoat: .09, clearcoatRoughness: .43, side: DoubleSide, envMapIntensity: .76,
  })), helixMotion, .94);
  const membrane = livingHelix(new MeshPhysicalMaterial({ color: 0x62666a, metalness: .82, roughness: .39,
    clearcoat: .07, side: DoubleSide, envMapIntensity: .81 }), helixMotion, .67);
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
