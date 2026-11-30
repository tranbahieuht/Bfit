import {
  Camera, LinearFilter, Matrix3, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget,
  type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import { ease } from './camera';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';

// Progress, spatial focus (x, y, z), nebula weight, bank angle, lensing weight.
const exposures = [
  [0, .18, .05, -2.2, 1, .32, .82], [.052, .38, .31, -5.1, .84, .40, .73],
  [.112, .69, .05, -11.8, .76, .48, .26], [.205, 1.10, -.04, -19.0, .68, .05, .33],
  [.291, -.66, .28, -27.2, .88, -.26, .47], [.365, -.25, .39, -37.0, .89, .49, .59],
  [.461, 1.55, .12, -45.9, 1.21, .17, .90], [.551, 1.11, -.09, -52.9, .92, -.39, .66],
  [.634, 1.12, .08, -58.6, 1.0, -.67, 1], [.701, 1.17, -.05, -62, .84, -.33, .73],
  [.751, 1.28, .17, -72.1, .53, .07, .42], [.838, 1.35, -.34, -83.45, 1.04, .32, .85],
  [.922, 1.63, .02, -91.2, 1.11, -.12, .87], [1, 1.63, .02, -91.2, .46, -.12, .27],
] as const;

const screen = /* glsl */`
  varying vec2 fieldUV;
  void main() {
    fieldUV = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }`;

export function cosmicVolume(renderer: WebGLRenderer) {
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false,
    minFilter: LinearFilter, magFilter: LinearFilter });
  target.texture.name = 'BFit atmospheric radiance';
  const pass = new ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      worldEye: { value: new Vector3() }, eyeBasis: { value: new Matrix3() }, lens: { value: new Vector2() },
      focus: { value: new Vector3() }, look: { value: new Vector4() },
      time: { value: 0 }, layers: { value: 3 }, distortion: { value: new Vector2() },
      intensity: { value: cosmicControls.nebulaIntensity }, brightness: { value: cosmicControls.backgroundBrightness },
    },
    vertexShader: screen,
    fragmentShader: /* glsl */`
      varying vec2 fieldUV;
      uniform vec3 worldEye, focus;
      uniform mat3 eyeBasis;
      uniform vec2 lens, distortion;
      uniform vec4 look;
      uniform float time, layers, intensity, brightness;

      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float vapor(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = smoothstep(0.0, 1.0, fract(p));
        float a = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x);
        float b = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), f.x);
        return mix(a, b, f.y);
      }
      float bell(float t) { return exp(-t*t); }
      mat2 rotation(float a) {
        float s = sin(a), c = cos(a);
        return mat2(c, -s, s, c);
      }
      void main() {
        vec2 uv = fieldUV * 2.0 - 1.0;
        vec3 ray = eyeBasis * vec3(uv * lens, -1.0);
        vec3 forward = eyeBasis * vec3(0.0, 0.0, -1.0);
        float focusDepth = clamp(dot(focus - worldEye, forward), 2.4, 23.0);
        float wake = .94 + .06 * sin(time * .163 + .55 * sin(time * .071));
        float presence = 0.0;
        float scattering = 0.0;
        float stageTwist = look.z * .144;
        for (int layer = 0; layer < 3; layer++) {
          if (float(layer) >= layers) break;
          float order = float(layer);
          float depth = focusDepth + 2.4 + order * 6.7;
          vec3 slice = worldEye + ray * depth - focus;
          vec2 q = slice.xy / (vec2(2.4, 1.62) + vec2(.245, .164) * depth);
          q = rotation(look.y + order * .29) * q;
          float field = dot(q,q);
          float bend = stageTwist / (field + .55);
          q += bend * vec2(-q.y, q.x);
          q -= distortion * (.044 - .012 * order);
          float drift = time * (.047 - .009 * order);
          vec2 cloud = q * vec2(3.0, 3.7) + vec2(order * 4.4 - drift, .23 * slice.z);
          float broad = vapor(cloud);
          float filaments = vapor(rotation(.49) * cloud * vec2(2.05, 2.36) + vec2(broad * 2.1, drift));
          float density = .34 + .66 * smoothstep(.11, .85, .73 * broad + .27 * filaments);
          float flow = q.y - .34 * sin(q.x * 2.05 + .73 + order * .64) + .18 * q.x;
          flow += .22 * (broad - .5) + .058 * sin(drift + q.x * 3.0);
          float arc = bell(flow / (.27 + .06 * order));
          float crest = bell((flow + .025 + .11 * (filaments - .5)) / (.10 + .045 * order));
          float fold = density * (.23 * arc + .098 * crest) * bell((q.x - .19 * order) * .85);
          float shelf = .145 * density * bell(length((q + vec2(.31,-.19)) * vec2(.94, 1.65)));
          float layerFade = smoothstep(0.0, 1.0, layers - order);
          float weight = (.58 - .14 * order) * (1.0 - presence * .62) * layerFade;
          presence += (fold + shelf) * weight;
          scattering += (crest * .37 + arc * .085) * density * weight;
        }
        vec2 center = fieldUV - vec2(.51,.57);
        float floorLight = .083 * bell(length(center * vec2(2.36,2.58)));
        float vignette = 1.0 - .58 * smoothstep(.35, 1.23, length(uv * vec2(.87,.91)));
        float lower = .36 + .64 * smoothstep(.015,.45,fieldUV.y);
        float grain = (hash(gl_FragCoord.xy) - .5) * .003;
        float strength = look.x * intensity * wake * (1.0 + .16 * (3.0 - layers));
        float alpha = (floorLight + presence * strength) * vignette * lower * look.w;
        float radiance = (.34 + .37 * clamp(scattering, 0.0, .5)) * brightness;
        gl_FragColor = vec4(vec3(radiance), clamp(alpha + grain*look.w, 0.0, .80));
      }`,
  });
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { atmosphereMap: { value: target.texture } },
    vertexShader: screen,
    fragmentShader: /* glsl */`
      varying vec2 fieldUV;
      uniform sampler2D atmosphereMap;
      void main() {
        gl_FragColor = texture2D(atmosphereMap, fieldUV);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new PlaneGeometry(2, 2);
  const screenMesh = new Mesh(geometry, material);
  screenMesh.frustumCulled = false;
  screenMesh.renderOrder = -12;
  const sample = new Mesh(geometry, pass);
  sample.frustumCulled = false;
  const bufferScene = new Scene().add(sample);
  const bufferCamera = new Camera();
  let previousTime = -100;
  let previousProgress = -1;
  let layerTarget = 3;
  let previousLayerTime = -1;

  return {
    mesh: screenMesh,
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      const scale = mode.atmosphere * Math.min(1.12, ratio);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      layerTarget = mode.detail;
      if (previousLayerTime < 0) pass.uniforms.layers.value = layerTarget;
      previousTime = -100;
      return `${w}x${h}`;
    },
    update(t: number, progress: number, x: number, y: number, entrance: number, camera: PerspectiveCamera, mode: CosmicQuality) {
      const visibility = entrance * (1 - .82 * ease(.935, .999, progress));
      screenMesh.visible = visibility > .002;
      if (!screenMesh.visible) return;
      if (t - previousTime < 1 / mode.atmosphereHz && Math.abs(progress - previousProgress) < .007) return;
      previousTime = t;
      previousProgress = progress;
      let i = 0;
      while (i < exposures.length - 2 && progress > exposures[i + 1][0]) i++;
      const a = exposures[i], b = exposures[i + 1];
      const weight = ease(a[0], b[0], progress);
      const at = (key: 1 | 2 | 3 | 4 | 5 | 6) => a[key] + (b[key] - a[key]) * weight;
      const uniforms = pass.uniforms;
      if (previousLayerTime >= 0) {
        const difference = layerTarget - uniforms.layers.value;
        uniforms.layers.value += Math.abs(difference) < .015 ? difference
          : difference * -Math.expm1(-Math.min(.12, t - previousLayerTime) / .23);
      }
      previousLayerTime = t;
      uniforms.focus.value.set(at(1), at(2), at(3));
      uniforms.look.value.set(at(4), at(5), at(6), visibility);
      uniforms.time.value = t;
      uniforms.distortion.value.set(x, -y);
      camera.updateMatrixWorld();
      uniforms.worldEye.value.copy(camera.position);
      uniforms.eyeBasis.value.setFromMatrix4(camera.matrixWorld);
      const lens = camera.projectionMatrix.elements;
      uniforms.lens.value.set(1 / lens[0], 1 / lens[5]);
      renderer.setRenderTarget(target);
      renderer.render(bufferScene, bufferCamera);
      renderer.setRenderTarget(null);
    },
    dispose() {
      target.dispose();
      pass.dispose();
      material.dispose();
    },
  };
}
