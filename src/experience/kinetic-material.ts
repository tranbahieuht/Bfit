import type { MeshPhysicalMaterial, Vector4 } from 'three';
import { spectralUniforms, type Spectrum } from './spectrum';

export type MotionUniform = { value: Vector4 };

// Coordinates are shared by adjoining meshes so a junction moves with its stem.
export function bendMaterial(material: MeshPhysicalMaterial, motion: MotionUniform, family: 'neural' | 'time' | 'core', spectrum: Spectrum) {
  const base = material.onBeforeCompile;
  const period = family === 'core' ? 1.8 : family === 'time' ? .64 : .44;
  const response = family === 'neural' ? .12 : family === 'time' ? .19 : .15;
  material.customProgramCacheKey = () => `bfit-bend-${family}-${base.toString()}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.surfaceMotion = motion;
    Object.assign(shader.uniforms, spectrum);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec4 surfaceMotion;
        varying float anatomyDepth;
        varying vec2 anatomyPlane;
        vec2 bendAt(float depth) {
          float phase = depth * ${period.toFixed(2)} - surfaceMotion.x * .57;
          return surfaceMotion.w * vec2(.68 * sin(phase), .49 * cos(phase * 1.37 + .8));
        }`)
      .replace('#include <morphnormal_vertex>', `#include <morphnormal_vertex>
        vec2 slope = (bendAt(position.z + .045) - bendAt(position.z - .045)) / .09;
        objectNormal.z -= dot(objectNormal.xy, slope);`)
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        anatomyDepth = -transformed.z;
        anatomyPlane = transformed.xy;
        transformed.xy += bendAt(transformed.z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 surfaceMotion;
        varying float anatomyDepth;
        varying vec2 anatomyPlane;
        ${spectralUniforms}`)
      .replace('#include <opaque_fragment>', `
        float offsetDepth = (anatomyDepth - surfaceMotion.y) * ${family === 'core' ? '1.6' : '.51'};
        float traveling = exp(-offsetDepth * offsetDepth) * surfaceMotion.z;
        float glancing = 1.0 - abs(dot(normalize(vViewPosition), normal));
        outgoingLight *= 1.0 + traveling * glancing * ${response.toFixed(2)};
        float pulse = fract(anatomyDepth*${family === 'core' ? '1.08' : '.226'} - surfaceMotion.x*.29 + .19*sin(anatomyPlane.y*2.4));
        float impulse = smoothstep(.62,.85,pulse) * (1.0-smoothstep(.92,1.0,pulse));
        float sheath = smoothstep(.20,.86,glancing);
        vec3 sheathColor = mix(chromaBody,chromaEdge,.45 + .31*sin(anatomyDepth*.41+anatomyPlane.x*.91));
        ${family === 'neural' ? `
          float transillumination = .33 + .17*sin(anatomyDepth*.49 + anatomyPlane.x*.69);
          float pearlescence = clamp(dot(outgoingLight,vec3(.2126,.7152,.0722)), .0, .78);
          outgoingLight = mix(outgoingLight, (sheathColor*.91 + chromaLight*.19)*pearlescence*2.18,
            min(.51, transillumination * chromaMotion.z));
        ` : ''}
        outgoingLight += (sheathColor * (.034 + sheath*${family === 'neural' ? '.19' : '.082'})
          + mix(sheathColor,chromaLight,.46) * (impulse*.116 + traveling*.028) * (.27 + .73*sheath)) * chromaMotion.z;
        #include <opaque_fragment>`);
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
