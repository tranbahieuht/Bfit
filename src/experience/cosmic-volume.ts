import {
  Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, Vector2, Vector3,
  type PerspectiveCamera,
} from 'three';
import { loadImage, skyURL } from './journey-assets';
import { ease } from './camera';
import { cosmicControls, type CosmicQuality } from './cosmic-controls';
import { spectralUniforms, type Spectrum } from './spectrum';

const stages = [
  // Scroll, world-space pan, rotation and grade mixing.
  [0, -.003, .004, -.035, .03], [.086, .047, -.075, -.19, .58],
  [.184, .083, -.043, -.12, .67], [.277, -.061, .040, .21, .48],
  [.373, -.016, -.017, .11, .53], [.478, .037, -.045, -.19, .44],
  [.627, -.011, .053, .162, .52], [.743, .055, .012, .04, .46],
  [.882, -.045, -.013, -.12, .39], [.939, -.016, .005, -.059, .25], [1, -.016, .005, -.059, .25],
] as const;

export function cosmicVolume(spectrum: Spectrum, invalidate: () => void) {
  const pictures: Partial<Record<'wide' | 'portrait', Texture>> = {};
  const requested = new Set<string>();
  let selected: 'wide' | 'portrait' = 'wide';
  let active: Texture | undefined;
  let started = false;
  const lifetime = new AbortController();
  let firstVisible = -1;
  let previous = -1;
  let targetTurbulence = 1;
  const direction = new Vector3();
  const geometry = new PlaneGeometry(2,2);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      ...spectrum, sky: { value: null as Texture | null }, aperture: { value: new Vector2(1,1) },
      travel: { value: new Vector2() }, gaze: { value: new Vector2() },
      intensity: { value: cosmicControls.backgroundBrightness }, time: { value: 0 }, turn: { value: 0 },
      grade: { value: 0 }, platinum: { value: 0 }, opacity: { value: 0 }, turbulence: { value: .65 },
    },
    vertexShader: /* glsl */`
      varying vec2 frame;
      void main() {
        frame = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 frame;
      uniform sampler2D sky;
      uniform vec2 aperture, travel, gaze;
      uniform float intensity, time, turn, grade, platinum, opacity, turbulence;
      ${spectralUniforms}
      mat2 rotate(float angle) {
        float s = sin(angle), c = cos(angle);
        return mat2(c, -s, s, c);
      }
      void main() {
        vec2 field = frame - .5;
        vec2 view = rotate(turn) * (field * aperture);
        vec2 atmosphere = .5+view*.82+travel;
        float flow = atmosphere.x*7.4-atmosphere.y*4.3;
        float large = sin(flow + .57*sin(atmosphere.y*6.8-time*.077) - time*.101);
        float fold = sin(atmosphere.y*14.0+atmosphere.x*5.2+time*.145+large*.83);
        vec2 advection = vec2(.009*large+.005*fold,.016*large-.005*fold) * turbulence;
        vec3 farLight = texture2D(sky,atmosphere+gaze*.008+advection).rgb;
        float value = dot(farLight, vec3(.2126,.7152,.0722));
        vec3 scattered = mix(chromaBody,chromaEdge,smoothstep(.018,.14,value+field.x*.05));
        vec3 pearl = value * mix(vec3(.53,.70,1.05), scattered * 3.10, .73);
        farLight = mix(farLight, pearl+chromaFloor*.38, grade);
        farLight = mix(farLight, value*vec3(.70,.80,.99), platinum);
        float vignette = 1.0 - .43*smoothstep(.24,.72,length(field*vec2(.82,.99)));
        float bedding = .69 + .31*smoothstep(-.49,-.12,field.y);
        float movingLight = 1.0 + .16*large*smoothstep(.026,.23,value)*turbulence;
        gl_FragColor = vec4(farLight*intensity*vignette*bedding*movingLight,opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry,material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -16;

  function setPicture(kind: 'wide' | 'portrait', image: HTMLImageElement) {
    const texture = new Texture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
    pictures[kind] = texture;
    invalidate();
  }

  function request(kind: 'wide' | 'portrait') {
    if (requested.has(kind) || pictures[kind]) return;
    requested.add(kind);
    void loadImage(skyURL(kind), lifetime.signal)
      .then((image) => { if (!lifetime.signal.aborted) setPicture(kind, image); })
      .catch(() => {});
  }

  return {
    mesh,
    setPicture,
    textures() { return Object.values(pictures); },
    release() {
      started = true;
      // A viewport rotation can select a different sky after startup.
      if (firstVisible >= 0 && !pictures[selected]) request(selected);
    },
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      selected = width/height < .78 ? 'portrait' : 'wide';
      if (started && firstVisible >= 0) request(selected);
      targetTurbulence = .36 + .64 * mode.secondary;
      if (previous < 0) material.uniforms.turbulence.value = targetTurbulence;
      return `spatial-${mode.name} ${Math.round(width*ratio)}x${Math.round(height*ratio)}`;
    },
    update(t: number, progress: number, x: number, y: number, camera: PerspectiveCamera, density: number) {
      const picture = pictures[selected] ?? active ?? pictures.wide ?? pictures.portrait;
      if (!picture) return;
      if (picture !== active) {
        active = picture;
        material.uniforms.sky.value = picture;
      }
      const image = picture.image as HTMLImageElement;
      const ratio = image.naturalWidth/image.naturalHeight;
      material.uniforms.aperture.value.set(Math.min(1,camera.aspect/ratio),Math.min(1,ratio/camera.aspect));
      if (firstVisible < 0) firstVisible = t;
      mesh.visible = true;
      let i = 0;
      while (i < stages.length-2 && progress > stages[i+1][0]) i++;
      const a = stages[i], b = stages[i+1];
      const w = ease(a[0],b[0],progress);
      const channel = (j: 1 | 2 | 3 | 4) => a[j]+(b[j]-a[j])*w;
      camera.getWorldDirection(direction);
      material.uniforms.travel.value.set(channel(1)*.61-.116*direction.x, channel(2)*.62-.109*direction.y);
      material.uniforms.gaze.value.set(x,-y);
      material.uniforms.time.value = t * cosmicControls.motionIntensity;
      const blend = -Math.expm1(-Math.min(.065,Math.max(0,t-previous))/.46);
      previous = t;
      material.uniforms.turbulence.value += (targetTurbulence-material.uniforms.turbulence.value)*blend;
      material.uniforms.turn.value = channel(3);
      material.uniforms.grade.value = Math.min(.82, channel(4) * density * cosmicControls.nebulaIntensity);
      material.uniforms.platinum.value = .64 * ease(.859,.929,progress);
      material.uniforms.opacity.value = ease(0,.31,t-firstVisible) * (1-.77*ease(.932,.999,progress));
    },
    dispose() {
      lifetime.abort();
      for (const texture of Object.values(pictures)) texture.dispose();
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
