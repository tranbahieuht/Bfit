import type { MeshPhysicalMaterial, Vector4 } from 'three';
import { spectralUniforms, type Spectrum } from './spectrum';

export type MotionUniform = { value: Vector4 };

export const tissueRates = { neural: [.44,.71], time: [.64,.37], core: [1.8,.49] } as const;
export const tissueFlow = /* glsl */`
  vec2 tissueBend(float z, float time, vec2 rates, float amplitude) {
    float phase=z*rates.x-time*rates.y;
    float swell=z*rates.x*.38+time*.147;
    return amplitude*(vec2(.61*sin(phase),.46*cos(phase*1.37+.8))
      +vec2(.23*sin(swell+.6),.16*cos(swell-.2)));
  }
`;

// Coordinates are shared by adjoining meshes so a junction moves with its stem.
export function bendMaterial(material: MeshPhysicalMaterial, motion: MotionUniform, family: keyof typeof tissueRates, spectrum: Spectrum) {
  const base = material.onBeforeCompile;
  const rates = tissueRates[family].map((n)=>n.toFixed(2)).join(',');
  const response = family === 'neural' ? .075 : family === 'time' ? .055 : .092;
  material.customProgramCacheKey = () => `bfit-bend-${family}-${base.toString()}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.surfaceMotion = motion;
    Object.assign(shader.uniforms, spectrum);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec4 surfaceMotion;
        varying float anatomyDepth;
        ${tissueFlow}
        vec2 bendAt(float depth) {
          return tissueBend(depth,surfaceMotion.x,vec2(${rates}),surfaceMotion.w);
        }`)
      .replace('#include <morphnormal_vertex>', `#include <morphnormal_vertex>
        vec2 slope = (bendAt(position.z + .045) - bendAt(position.z - .045)) / .09;
        objectNormal.z -= dot(objectNormal.xy, slope);`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        anatomyDepth = -transformed.z;
        transformed.xy += bendAt(transformed.z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 surfaceMotion;
        varying float anatomyDepth;
        ${spectralUniforms}`)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float offsetDepth = (anatomyDepth - surfaceMotion.y) * ${family === 'core' ? '1.6' : '.51'};
        float traveling = exp(-offsetDepth * offsetDepth) * surfaceMotion.z;
        totalEmissiveRadiance += chromaEdge * traveling * ${response.toFixed(3)} * chromaMotion.z;`);
  };
  return material;
}

export function growthMaterial(material: MeshPhysicalMaterial, reach: { value: number }) {
  const base = material.onBeforeCompile;
  const cache = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${cache}:growth`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.growthReach = reach;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float growthReach;
        attribute vec3 growthCenter;
        attribute float growthArrival;
        varying float arrival;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        arrival = growthArrival;
        float unfold = smoothstep(0., .096, growthReach - arrival);
        transformed = mix(growthCenter, transformed, .06 + unfold * .94);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float growthReach;\nvarying float arrival;')
      .replace('#include <opaque_fragment>', `
        if (arrival > growthReach) discard;
        float edge = smoothstep(.015,.085,growthReach-arrival);
        outgoingLight *= .72 + .28 * edge;
        #include <opaque_fragment>`);
  };
  return material;
}

export function microSurface(material: MeshPhysicalMaterial) {
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader,renderer) => {
    base(shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 tissuePoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntissuePoint = position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 tissuePoint;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 pore = tissuePoint * 47.0;
        float resolved = 1.0 - smoothstep(.20,1.27,length(fwidth(pore)));
        float film = (.60 * sin(pore.x + .6*sin(pore.z)) * cos(pore.y - .66*cos(pore.z))
          + .24 * sin(pore.z*1.37+pore.y*.51) * cos(pore.x*1.56)) * .0017;
        vec3 tissueDX = dFdx(-vViewPosition);
        vec3 tissueDY = dFdy(-vViewPosition);
        vec3 tissueX = cross(tissueDY, normal);
        vec3 tissueY = cross(normal, tissueDX);
        float tissueDet = dot(tissueDX, tissueX);
        normal = normalize(max(.000001,abs(tissueDet))*normal
          - sign(tissueDet)*resolved*(dFdx(film)*tissueX+dFdy(film)*tissueY));`);
  };
  return material;
}
