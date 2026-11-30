import {
  LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, TextureLoader, Vector2, type WebGLRenderer,
} from 'three';
import { basePath } from '../components/content';
import { ease } from './camera';
import type { CosmicQuality } from './cosmic-controls';

const shots = [
  { name: 'body', range: [.075,.126,.194,.246], widescreen: [.51,.716,1.055], portrait: [.49,.745,1.58] },
  { name: 'mind', range: [.240,.304,.362,.420], widescreen: [.425,.585,.985], portrait: [.590,.747,1.69] },
  { name: 'time', range: [.398,.461,.519,.574], widescreen: [.669,.553,.792], portrait: [.510,.736,1.49] },
  { name: 'bana', range: [.544,.610,.693,.749], widescreen: [.535,.569,.990], portrait: [.499,.722,1.56] },
] as const;
const takes = ['bana-01','bana-02','bana-03','bana','bana-04','bana-05','bana-06'];
const compactTakes = ['bana-02','bana','bana-05'];
const plateAspect = 1.6;

export function rebirthFilm(renderer: WebGLRenderer, invalidate: () => void) {
  const loader = new TextureLoader();
  const loaded = new Map<string, Texture>();
  const pending = new Set<string>();
  const failed = new Set<string>();
  const uniforms = {
    frameA: { value: null as Texture | null }, frameB: { value: null as Texture | null },
    origin: { value: new Vector2() }, size: { value: new Vector2(1,1) },
    blend: { value: 0 }, presence: { value: 0 }, inset: { value: 0 }, passage: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
      varying vec2 screenUV;
      void main() {
        screenUV = uv;
        gl_Position = vec4(position.xy,.998,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 screenUV;
      uniform sampler2D frameA, frameB;
      uniform vec2 origin, size;
      uniform float blend, presence, inset, passage;
      void main() {
        vec2 uv = (screenUV-origin)/size+.5;
        if (min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)) <= 0.) discard;
        vec4 a = texture2D(frameA,uv);
        vec4 b = blend > .001 ? texture2D(frameB,uv) : a;
        vec4 composite = mix(vec4(a.rgb*a.a,a.a),vec4(b.rgb*b.a,b.a),blend);
        float falloff = smoothstep(0.,.045,uv.x)*smoothstep(0.,.045,1.-uv.x)
          *smoothstep(0.,.071,uv.y)*smoothstep(0.,.042,1.-uv.y);
        float edge = uv.x - .11*sin(uv.y*5.0) + .12*(uv.y-.5);
        float reveal = mix(.44,1.,smoothstep(edge-.26,edge+.06,passage));
        float veil = 1. - inset * (1.-smoothstep(.13,.49,screenUV.y));
        gl_FragColor = vec4(composite.rgb/max(.001,composite.a),composite.a*falloff*presence*reveal*veil);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new PlaneGeometry(2,2);
  const mesh = new Mesh(geometry,material);
  mesh.renderOrder = -7;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let disposed = false;
  let activeName = '';
  let arrival = 0;
  const state = { body: 0, mind: 0, time: 0, bana: 0, current: '' };

  function request(name: string) {
    if (pending.size >= 2 || pending.has(name) || loaded.has(name) || failed.has(name)) return;
    pending.add(name);
    loader.load(`${basePath}/cgi/rebirth/${name}.webp`, (texture) => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = LinearFilter;
      const upload = () => {
        pending.delete(name);
        if (disposed) { texture.dispose(); return; }
        renderer.initTexture(texture);
        loaded.set(name,texture);
        invalidate();
      };
      if (window.requestIdleCallback) window.requestIdleCallback(upload, {timeout: 120});
      else upload();
    }, undefined, () => { pending.delete(name); failed.add(name); });
  }

  return {
    mesh,
    update(time: number, progress: number, aspect: number, x: number, y: number, mode: CosmicQuality, motion: number) {
      state.body = state.mind = state.time = state.bana = 0;
      state.current = '';
      const portrait = aspect < .85;
      let strength = 0;
      let active: typeof shots[number] | undefined;
      for (const shot of shots) {
        const [entry,inward,outward,exit] = shot.range;
        const value = ease(entry,inward,progress) * (1-ease(outward,exit,progress));
        if (value > strength) { strength = value; active = shot; }
      }
      if (active) request(active.name);
      const next = shots.find((shot) => progress < shot.range[0] && shot.range[0]-progress < .088);
      if (next && (progress > .012 || time > 1.2)) request(next.name);
      if (progress > .535 && progress < .756) request('bana');
      mesh.visible = Boolean(active && loaded.has(active.name));
      const frame = active && loaded.get(active.name);
      if (!active || !frame) { activeName = ''; return state; }
      if (activeName !== active.name) { arrival = time; activeName = active.name; }

      const sequence = mode.name === 'high' ? takes : compactTakes;
      const seek = ease(active.range[0],active.range[3],progress);
      const index = seek*(sequence.length-1);
      const from = sequence[Math.floor(index)];
      const to = sequence[Math.ceil(index)];
      if (active.name === 'bana' && mode.name !== 'low') {
        request(from);
        request(to);
      }
      const a = active.name === 'bana' ? loaded.get(from) : undefined;
      const b = active.name === 'bana' ? loaded.get(to) : undefined;
      uniforms.frameA.value = a && b ? a : frame;
      uniforms.frameB.value = b ?? frame;
      uniforms.blend.value = a && b ? index%1 : 0;
      const [cx,cy,height] = portrait ? active.portrait : active.widescreen;
      const distance = (.954+.123*seek) * (1 + .007*Math.sin(time*.36)*motion);
      if (portrait) uniforms.size.value.set(height*distance,height*distance*aspect/plateAspect);
      else uniforms.size.value.set(height*distance*plateAspect/aspect,height*distance);
      uniforms.origin.value.set(cx + .022*(seek-.5) + .010*x,cy + .024*(seek-.5) + .009*y);
      uniforms.inset.value = portrait ? .78 : active.name === 'body' ? .64 : .22;
      uniforms.passage.value = .18+1.03*ease(active.range[0],active.range[1],progress);
      uniforms.presence.value = strength * (.82+.18*ease(0,.28,time-arrival));
      state[active.name] = uniforms.presence.value;
      state.current = active.name;
      // Keep the current pair and nearby establishing shots. Other textures can be reloaded from cache.
      if (loaded.size > (portrait ? 5 : 6)) {
        const preserve = new Set([active.name, next?.name, from,to]);
        for (const [name,texture] of loaded) {
          if (preserve.has(name)) continue;
          loaded.delete(name);
          texture.dispose();
          break;
        }
      }
      return state;
    },
    dispose() {
      disposed = true;
      mesh.removeFromParent();
      for (const texture of loaded.values()) texture.dispose();
      loaded.clear();
      geometry.dispose();
      material.dispose();
    },
  };
}
