import {
  Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, TextureLoader, Vector2,
  type PerspectiveCamera,
} from 'three';
import portraitSky from '../../public/cgi/rebirth/nebula-portrait.webp';
import wideSky from '../../public/cgi/rebirth/nebula.webp';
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
  let disposed = false;
  let firstVisible = -1;
  let allowForeground = true;
  const loader = new TextureLoader();
  const geometry = new PlaneGeometry(2,2);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      ...spectrum, sky: { value: null as Texture | null }, aperture: { value: new Vector2(1,1) },
      travel: { value: new Vector2() }, gaze: { value: new Vector2() },
      intensity: { value: cosmicControls.backgroundBrightness }, time: { value: 0 }, turn: { value: 0 },
      grade: { value: 0 }, platinum: { value: 0 }, opacity: { value: 0 }, foreground: { value: 1 },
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
      uniform float intensity, time, turn, grade, platinum, opacity, foreground;
      ${spectralUniforms}
      mat2 rotate(float angle) {
        float s = sin(angle), c = cos(angle);
        return mat2(c, -s, s, c);
      }
      void main() {
        vec2 field = frame - .5;
        vec2 view = rotate(turn) * (field * aperture);
        vec2 buoyancy = vec2(.004*sin(time*.111), .006*cos(time*.089));
        vec3 farLight = texture2D(sky, .5 + view*.88 + travel*.57 + gaze*.014 + buoyancy).rgb;
        if (foreground > .012) {
          vec2 bank = .5 + view*.77 + travel + gaze*.033 - buoyancy*1.45;
          bank.y -= .025*sin(field.x*2.9+time*.091);
          vec3 nearLight = texture2D(sky, bank).rgb;
          float edge = smoothstep(.28,.62,abs(field.x)+max(0.,.13-field.y));
          float fog = (.14 + .26*edge) * foreground;
          farLight = mix(farLight, nearLight, fog);
        }
        float value = dot(farLight, vec3(.2126,.7152,.0722));
        vec3 scattered = mix(chromaBody,chromaEdge,smoothstep(.018,.14,value+field.x*.05));
        vec3 pearl = value * mix(vec3(.53,.70,1.05), scattered * 3.10, .73);
        farLight = mix(farLight, pearl+chromaFloor*.38, grade);
        farLight = mix(farLight, value*vec3(.70,.80,.99), platinum);
        float vignette = 1.0 - .43*smoothstep(.24,.72,length(field*vec2(.82,.99)));
        float bedding = .69 + .31*smoothstep(-.49,-.12,field.y);
        gl_FragColor = vec4(farLight*intensity*vignette*bedding,opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry,material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -16;

  function request(kind: 'wide' | 'portrait') {
    if (requested.has(kind)) return;
    requested.add(kind);
    loader.load((kind === 'portrait' ? portraitSky : wideSky).src, (texture) => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = SRGBColorSpace;
      pictures[kind] = texture;
      invalidate();
    }, undefined, () => { requested.delete(kind); });
  }

  return {
    mesh,
    resize(width: number, height: number, ratio: number, mode: CosmicQuality) {
      selected = width/height < .78 ? 'portrait' : 'wide';
      request(selected);
      allowForeground = mode.name !== 'low';
      return `photographic ${Math.round(width*ratio)}x${Math.round(height*ratio)}`;
    },
    update(t: number, progress: number, x: number, y: number, camera: PerspectiveCamera, density: number) {
      const picture = pictures[selected] ?? active;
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
      material.uniforms.travel.value.set(channel(1)-.014*camera.position.x, channel(2)-.021*camera.position.y);
      material.uniforms.gaze.value.set(x,-y);
      material.uniforms.time.value = t * cosmicControls.motionIntensity;
      material.uniforms.turn.value = channel(3);
      material.uniforms.grade.value = Math.min(.82, channel(4) * density * cosmicControls.nebulaIntensity);
      material.uniforms.platinum.value = .64 * ease(.859,.929,progress);
      material.uniforms.opacity.value = ease(0,.31,t-firstVisible) * (1-.77*ease(.932,.999,progress));
      material.uniforms.foreground.value = allowForeground
        ? Math.max(ease(.005,.058,progress), .79*ease(.035,.28,Math.max(Math.abs(x),Math.abs(y)))) : 0;
    },
    dispose() {
      disposed = true;
      for (const texture of Object.values(pictures)) texture.dispose();
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
