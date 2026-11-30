import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Matrix4, MeshPhysicalMaterial,
  SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, Vector4,
} from 'three';
import { basePath } from '../components/content';
import plates from './opening-plates.json';
import { cosmicControls } from './cosmic-controls';
import { spectralUniforms, thinFilm, type Spectrum } from './spectrum';

const platePath = `${basePath}/cgi/opening`;
const cacheSize = 5;

export function prepareFoil(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  const aperture = geometry.morphAttributes.position?.[0];
  if (!aperture) return;
  const offsets = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const j = i * 3;
    offsets[j] = aperture.getX(i) - (geometry.morphTargetsRelative ? 0 : position.getX(i));
    offsets[j + 1] = aperture.getY(i) - (geometry.morphTargetsRelative ? 0 : position.getY(i));
    offsets[j + 2] = aperture.getZ(i) - (geometry.morphTargetsRelative ? 0 : position.getZ(i));
  }
  geometry.setAttribute('apertureOffset', new Float32BufferAttribute(offsets, 3));
  const deliveredUV = geometry.getAttribute('uv');
  const foil = geometry.getAttribute('foilCoordinates');
  const finishCoordinates = new Float32Array(position.count * 2);
  const uv = deliveredUV ? undefined : new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const along = deliveredUV ? deliveredUV.getX(i) : foil.getX(i);
    // The GLB stores the angle around the strip in V. The procedural mesh stores width directly.
    const across = deliveredUV ? (1 - Math.cos(deliveredUV.getY(i) * 2 * Math.PI)) * .5 : foil.getY(i);
    finishCoordinates[i * 2] = along;
    finishCoordinates[i * 2 + 1] = across;
    if (uv) {
      uv[i * 2] = along;
      uv[i * 2 + 1] = Math.atan2(foil.getZ(i), 1 - 2 * across) / (2 * Math.PI) + .5;
    }
  }
  geometry.setAttribute('finishCoordinates', new Float32BufferAttribute(finishCoordinates, 2));
  if (uv) geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

export function openingLook(invalidate: () => void, finishMotion: { value: Vector4 }, spectrum: Spectrum) {
  // Each plate shades the original 3D surface from its own calibrated camera.
  // During scroll the geometry supplies the silhouette, occlusion, and motion.
  const transparent = new DataTexture(new Uint8Array(4), 1, 1);
  transparent.needsUpdate = true;
  const cache = new Map<number, Texture>();
  const decoding = new Set<number>();
  const missing = new Set<number>();
  const loader = new TextureLoader();
  let wanted: number[] = [];
  let ended = false;
  let previousWindow = -2;
  let previousProgress = NaN;
  let revision = 0;
  let shownRevision = -1;
  let projected = false;

  const uniforms = [0, 1].map(() => ({
    filmA: { value: transparent as Texture }, filmB: { value: transparent as Texture },
    cameraA: { value: new Matrix4() }, cameraB: { value: new Matrix4() },
    eyeA: { value: new Vector3() }, eyeB: { value: new Vector3() },
    apertureFrame: { value: new Vector2() }, projectionWeight: { value: new Vector2() },
  }));
  const materials = uniforms.map((projection) => {
    const material = new MeshPhysicalMaterial({
      color: 0xb1b1b1, metalness: .96, roughness: .39, envMapIntensity: 1.24, side: DoubleSide,
      anisotropy: .66, clearcoat: .035, clearcoatRoughness: .43,
    });
    material.customProgramCacheKey = () => 'bfit-opening-projection';
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, projection, spectrum, { finishMotion });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 apertureOffset;
          attribute vec2 finishCoordinates;
          uniform mat4 cameraA, cameraB;
          uniform vec3 eyeA, eyeB;
          uniform vec2 apertureFrame;
          uniform vec4 finishMotion;
          varying vec4 plateA, plateB;
          varying vec3 plateRayA, plateRayB, plateNormal;
          varying vec2 brushCoordinates;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 posA = position + apertureOffset * apertureFrame.x;
          vec3 posB = position + apertureOffset * apertureFrame.y;
          plateA = cameraA * vec4(posA, 1.0);
          plateB = cameraB * vec4(posB, 1.0);
          plateRayA = eyeA - posA;
          plateRayB = eyeB - posB;
          plateNormal = normal;
          brushCoordinates = finishCoordinates;
          float seal = sin(3.14159 * finishCoordinates.x) * sin(3.14159 * finishCoordinates.y);
          transformed.z += .010 * finishMotion.x * seal * sin(finishMotion.y * .65 + finishCoordinates.x * 5.1);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D filmA, filmB;
          uniform vec2 projectionWeight;
          uniform vec4 finishMotion;
          varying vec4 plateA, plateB;
          varying vec3 plateRayA, plateRayB, plateNormal;
          varying vec2 brushCoordinates;
          ${spectralUniforms}${thinFilm}
          float brushNoise(float x) {
            float lane = floor(x);
            float fraction = smoothstep(0.0, 1.0, fract(x));
            vec2 seed = fract(sin(vec2(lane, lane + 1.0) * 16.761 + 1.73) * 14371.19);
            return (mix(seed.x, seed.y, fraction) - .5) * (1.0 - smoothstep(.3, 1.3, fwidth(x)));
          }
          vec4 radianceAt(sampler2D film, vec4 projection, vec3 ray, vec3 foilNormal) {
            vec2 uv = projection.xy / max(projection.w, .0001) * .5 + .5;
            vec2 bound = min(uv, 1.0 - uv);
            float field = smoothstep(.001, .035, min(bound.x, bound.y)) * step(.038, projection.w);
            vec4 sampleColor = texture2D(film, clamp(uv, 0.0, 1.0));
            float facing = smoothstep(.02, .25, dot(normalize(ray), foilNormal));
            return vec4(sampleColor.rgb, smoothstep(.46,.97,sampleColor.a) * field * facing);
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float along = brushCoordinates.x;
          float across = brushCoordinates.y;
          float lane = across + .0035 * sin(along * 19.0 + across * 8.0);
          float mill = .65 * brushNoise(lane * 49.0) + .35 * brushNoise(lane * 94.0 + .52);
          float satinGrain = .62 * brushNoise(lane * 204.0) + .38 * brushNoise(lane * 530.0 + .39);
          float finish = .57 + .43 * sin(along * 29.0 + across * 5.0);
          roughnessFactor = clamp(roughnessFactor * ${cosmicControls.roughness.toFixed(4)} + .064 * (mill + satinGrain) - .047 * finish, .2, .65);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float groove = (.61 * mill + .39 * satinGrain) * (.70 + .30 * finish);
          normal = normalize(normal + tbn[1] * groove * .047);
          float closeGlancing = (1.0 - finishMotion.x) * smoothstep(.35, .93,
            1.0 - abs(dot(normal, normalize(vViewPosition))));
          roughnessFactor = min(.68, roughnessFactor + .12 * closeGlancing);`)
        .replace('#include <colorspace_fragment>', `
          {
          vec3 foilNormal = normalize(plateNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec4 a = radianceAt(filmA, plateA, plateRayA, foilNormal);
          vec4 b = radianceAt(filmB, plateB, plateRayB, foilNormal);
          float weightA = (1.0 - projectionWeight.x) * a.a;
          float weightB = projectionWeight.x * b.a;
          float coverage = weightA + weightB;
          vec3 projectedRadiance = (a.rgb * weightA + b.rgb * weightB) / max(.001, coverage);
          float silver = dot(projectedRadiance, vec3(.2126, .7152, .0722));
          float edge = 1.0 - abs(dot(normalize(vViewPosition), normal));
          float reflection = sin(along * 11.0 - across * 3.0 + finishMotion.y * .42);
          float movingCard = .49 + .23 * sin(finishMotion.y * .22 + .43) + .16 * finishMotion.w;
          float cardDistance = (along - movingCard + across * .12) / .24;
          float sweep = finishMotion.x * (.12 * exp(-cardDistance * cardDistance) - .044 + .019 * reflection);
          // Carry the brush through the photographed light as well as the live specular lobe.
          float cardOffset = (across - .30 - .045 * reflection) / .24;
          float card = exp(-cardOffset * cardOffset);
          silver *= (.98 - .11 * smoothstep(.17, .76, silver))
            * (1.0 + groove * .49 + .043 * card + sweep);
          silver += .023 * smoothstep(.54, .95, edge) * smoothstep(.028, .22, silver);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(silver), coverage * projectionWeight.y * .88);
          float facing = 1.0 - edge;
          float filmWidth = 313.0 + 86.0*sin(along*7.4 + across*3.1 + finishMotion.w*.34);
          vec3 reflected = spectralFilm(facing, filmWidth, finishMotion.y*.30 + along*2.0, chromaBody, chromaEdge, chromaLight);
          float colorLight = dot(reflected, vec3(.2126,.7152,.0722));
          float brightMetal = dot(gl_FragColor.rgb, vec3(.2126,.7152,.0722));
          float reflectWindow = smoothstep(.034,.17,brightMetal) * (1.0-smoothstep(.54,.87,brightMetal));
          float grazingCard = smoothstep(.25,.84,edge) * (.48 + .52*card);
          gl_FragColor.rgb += (reflected - colorLight) * reflectWindow * (.24 + .76*grazingCard)
            * chromaMotion.y * ${(1.46*cosmicControls.reflection).toFixed(4)};
          float crease = (1.0 - smoothstep(.027, .12, abs(across - .81))) * (1.0 - smoothstep(.06, .31, silver));
          gl_FragColor.rgb *= 1.0 - .12 * crease;
          float unveiling = smoothstep(-.12, .20, 1.38 * finishMotion.z - .23 - along * .60 - across * .15);
          float gathering = smoothstep(-.48, .04, 1.38 * finishMotion.z - .28 - along * .72);
          gl_FragColor.rgb *= .099 + .872 * unveiling + .029 * edge * gathering;
          }
          #include <colorspace_fragment>`);
    };
    return material;
  });

  function fillQueue() {
    for (const index of wanted) {
      if (decoding.size >= 2) return;
      if (cache.has(index) || decoding.has(index) || missing.has(index)) continue;
      decoding.add(index);
      loader.load(`${platePath}/${plates[index].file}.webp`, (texture) => {
        decoding.delete(index);
        if (ended || !wanted.includes(index)) texture.dispose();
        else {
          texture.colorSpace = SRGBColorSpace;
          cache.set(index, texture);
          revision++;
          invalidate();
        }
        if (!ended) fillQueue();
      }, undefined, () => {
        decoding.delete(index);
        missing.add(index);
        if (!ended) fillQueue();
      });
    }
  }

  function update(progress: number) {
    if (previousProgress === progress && shownRevision === revision) return projected;
    previousProgress = progress;
    shownRevision = revision;
    const last = plates.length - 1;
    const edge = plates[last].progress;
    let low = 0;
    while (low < last - 1 && progress >= plates[low + 1].progress) low++;
    const high = low + 1;
    const keepNearOpening = progress <= edge + .012;
    const window = keepNearOpening ? low : -1;
    if (window !== previousWindow) {
      previousWindow = window;
      const desired = keepNearOpening ? [low, high, low - 1, high + 1, 0] : cache.has(0) ? [0] : [];
      wanted = [...new Set(desired.filter((index) => index >= 0 && index <= last))].slice(0, cacheSize);
      for (const [index, texture] of cache) {
        if (wanted.includes(index)) continue;
        cache.delete(index);
        texture.dispose();
      }
      fillQueue();
    }
    let frameA = cache.has(low) ? low : cache.has(high) ? high : -1;
    if (frameA < 0 && progress < edge + .002) {
      for (const index of cache.keys()) {
        if (Math.abs(progress - plates[index].progress) < .008 && (frameA < 0
          || Math.abs(progress - plates[index].progress) < Math.abs(progress - plates[frameA].progress))) frameA = index;
      }
    }
    const frameB = cache.has(high) ? high : frameA;
    const a = plates[frameA], b = plates[frameB];
    const between = a && b && frameA !== frameB
      ? Math.min(1, Math.max(0, (progress - a.progress) / (b.progress - a.progress))) : 0;
    const end = Math.min(1, Math.max(0, (edge + .002 - progress) / .005));
    const drift = a ? Math.min(Math.abs(progress - a.progress), Math.abs(progress - b.progress)) : 1;
    const alignment = 1 - Math.min(1, Math.max(0, (drift - .004) / .005));
    const coverage = a ? end * alignment : 0;
    projected = coverage > .002;
    for (let part = 0; part < uniforms.length; part++) {
      const entry = uniforms[part];
      entry.projectionWeight.value.set(between, coverage);
      if (!projected) {
        entry.filmA.value = entry.filmB.value = transparent;
        continue;
      }
      entry.filmA.value = cache.get(frameA) ?? transparent;
      entry.filmB.value = cache.get(frameB) ?? transparent;
      entry.cameraA.value.fromArray(a.bands[part].clip);
      entry.cameraB.value.fromArray(b.bands[part].clip);
      entry.eyeA.value.fromArray(a.bands[part].eye);
      entry.eyeB.value.fromArray(b.bands[part].eye);
      entry.apertureFrame.value.set(a.pose, b.pose);
    }
    return projected;
  }

  return {
    materials, update,
    dispose() {
      ended = true;
      wanted = [];
      for (const texture of cache.values()) texture.dispose();
      cache.clear();
      materials.forEach((material) => material.dispose());
      transparent.dispose();
    },
  };
}
