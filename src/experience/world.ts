import {
  ACESFilmicToneMapping, BufferGeometry, DirectionalLight, Float32BufferAttribute, FogExp2, Group, HemisphereLight, InstancedMesh,
  Mesh, PerspectiveCamera, Points, PointsMaterial, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { ease, placeCamera } from './camera';
import { atmosphere } from './atmosphere';
import { connectivePassages, neuralEnvironment } from './anatomy';
import { banaSculpture, timeArchitecture } from './forms';
import { randomSequence } from './geometry';
import { lightStudio, materials } from './materials';
import { damp, followScroll } from './opening-motion';
import { connectiveFibers, dna, logo, recollection, type Quality } from './sculptures';

// Scroll, key, edge, fill, environment angle, fog, exposure.
const studio = [
  [0,1.13,.85,.45,.09,.025,1.03],
  [.040,1.10,.97,.52,.06,.030,1.03],
  [.096,.72,2.20,.59,-.15,.064,1.06],
  [.198,.74,1.74,.81,-.13,.061,1.02],
  [.280,.81,1.64,.66,.12,.066,1.05],
  [.345,1.11,1.81,.67,.31,.055,1.11],
  [.411,.97,1.89,.50,.17,.069,1.04],
  [.466,1.18,1.45,.73,.36,.058,1.09],
  [.558,1.62,1.76,.63,.21,.066,1.02],
  [.634,1.10,1.47,.64,-.28,.054,1.03],
  [.702,.94,1.52,.69,-.12,.066,1.04],
  [.790,.96,1.22,.71,.07,.061,1.00],
  [.880,1.01,1.65,.64,.09,.049,1.02],
  [.927,1.19,.85,.49,.07,.035,1.03],
  [1,1.17,.84,.46,.08,.040,1.01],
] as const;

type ScrollState = { progress: number; index: number; fraction: number };
const qualities: Quality[] = [
  { detail: 18, sides: 8, branches: 9, threads: 12, particles: 150, dpr: 1 },
  { detail: 27, sides: 11, branches: 15, threads: 19, particles: 320, dpr: 1.35 },
  { detail: 42, sides: 14, branches: 22, threads: 30, particles: 620, dpr: 1.8 },
];

function initialQuality() {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 6;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const processors = navigator.hardwareConcurrency || 4;
  if (connection?.saveData || memory <= 2 || processors <= 3) return qualities[0];
  return matchMedia('(pointer: coarse)').matches || window.innerWidth < 900 || memory < 6 || processors < 6 ? qualities[1] : qualities[2];
}

function dust(quality: Quality) {
  const random = randomSequence(2026);
  const scatter = new Float32Array(quality.particles * 3);
  for (let i = 0; i < scatter.length; i += 3) {
    scatter[i] = (random() - .45) * 16;
    scatter[i + 1] = (random() - .5) * 11;
    scatter[i + 2] = 2.2 - random() * 99;
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(scatter, 3));
  return new Points(geometry, new PointsMaterial({ color: 0x8a909c, size: .038, transparent: true, opacity: .40, depthWrite: false }));
}

export function createWorld(canvas: HTMLCanvasElement, scroll: ScrollState, onReady: () => void, onFailure: () => void) {
  const preferredQuality = initialQuality();
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: preferredQuality !== qualities[0], powerPreference: 'default',
  });
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = Boolean(gpuInfo && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)));
  const quality = software ? qualities[0] : preferredQuality;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.setClearAlpha(0);

  const camera = new PerspectiveCamera(32, 1, .038, 45);
  const world = new Scene();
  const fog = new FogExp2(0x0d0d0e, .078);
  world.fog = fog;
  const environment = lightStudio();
  world.environment = environment;
  const logoLight = { value: new Vector2() };
  const helixMotion = { value: new Vector3(0, -1, 0) };
  const palette = materials(logoLight, helixMotion);
  const key = new DirectionalLight(0xf8f8f8, 1.24);
  key.position.set(-3.9, 4.8, 4.6);
  const strip = new DirectionalLight(0xe4e4e4, .45);
  strip.position.set(4.4, -.8, 3.5);
  const rim = new DirectionalLight(0xf2f2f2, 1.19);
  rim.position.set(0, 4, -3.3);
  world.add(key, strip, rim, new HemisphereLight(0xd4d4d4, 0x222222, .48));

  const source = logo(palette, quality, true);
  const { group: rails, rootMesh, groove } = dna(palette, quality);
  const passages = connectivePassages(palette,quality);
  const nerves = neuralEnvironment(palette,quality);
  const loop = timeArchitecture(palette,quality);
  const core = banaSculpture(palette,quality);
  const recedingMetal = palette.graphite.clone();
  recedingMetal.transparent = true;
  recedingMetal.depthWrite = false;
  const filaments = connectiveFibers(recedingMetal, quality, core.exit);
  const closing = logo(palette, quality);
  const recall = new Group();
  const memory = recollection(palette, quality);
  recall.add(...memory);
  closing.group.position.set(1.63, .02, -91.2);
  const atmosphericDust = dust(quality);
  const backlight = atmosphere(Math.round(quality.particles * .29));
  world.add(backlight.group, source.group, rails, passages.group, nerves.group, loop.group, core.group, filaments, closing.group, recall, atmosphericDust);

  let frame = 0;
  let disposed = false;
  let lost = false;
  let dprLimit = software ? .84 : quality.dpr;
  const minimumDpr = software ? .58 : .74;
  let last = 0;
  let lastPaint = 0;
  let cadence = 0;
  let poor = 0;
  let demand = true;
  let seconds = 0;
  let renderedProgress = NaN;
  const pointerTarget = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0 };
  let narrow = false;

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    narrow = w / h < .88;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const ratio = Math.min(window.devicePixelRatio || 1, dprLimit, Math.sqrt(3_500_000 / (w * h)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    backlight.resize(camera.aspect, ratio);
    invalidate();
  }

  function layout(ms: number, dt: number) {
    seconds += dt;
    const t = seconds;
    const p = Number.isNaN(renderedProgress) ? scroll.progress : followScroll(renderedProgress, scroll.progress, dt);
    renderedProgress = p;
    const pointerActive = p < .055 || scroll.index === 4;
    pointer.x = damp(pointer.x, pointerActive ? pointerTarget.x : 0, dt, .103);
    pointer.y = damp(pointer.y, pointerActive ? pointerTarget.y : 0, dt, .103);
    const join = ease(.880, .907, p);
    const entrance = 1 - ease(.018, .053, p);
    placeCamera(camera, p, pointer.x * .66 + Math.sin(t * .43) * .34, pointer.y, narrow);
    source.group.visible = p < .087;
    rails.visible = p >= .036 && p < .349;
    groove.visible = p > .071 && p < .276;
    nerves.group.visible = p > .222 && p < .551;
    loop.group.visible = p > .366 && p < .656;
    core.group.visible = p > .522 && p < .797;
    filaments.visible = p > .539 && p < .899;
    closing.group.visible = p > .867;
    recall.visible = p > .850 && p < .907;
    atmosphericDust.visible = p > .74 && p < .879;

    const entryLight = ease(.044,.097,p);
    const travel = ease(.005,.069,p);
    const passage = ease(.048,.157,p);
    const middle = ease(.064,.097,p) * (1 - ease(.219,.281,p));
    helixMotion.value.set(middle, 1.4 + 16.8 * passage + .65 * middle * Math.sin(t * .72), t);
    logoLight.value.set(p > .867 ? 1 - join : travel, t);
    backlight.update(t, pointer.x, ease(0,.072,p), 1 - ease(.031,.068,p),
      ease(.056,.098,p) * (1 - ease(.215,.282,p)), .80 * ease(.89,.916,p) * (1 - ease(.94,.962,p)),p);
    const studioSweep = entrance * (.026 * Math.sin(t * .37) + .036 * pointer.x) + middle * .03 * Math.sin(t * .53);
    let shot=0;
    while(shot<studio.length-2 && p>studio[shot+1][0]) shot++;
    const a=studio[shot];
    const b=studio[shot+1];
    const blend=ease(a[0],b[0],p);
    key.intensity=a[1]+(b[1]-a[1])*blend;
    rim.intensity=a[2]+(b[2]-a[2])*blend;
    strip.intensity=a[3]+(b[3]-a[3])*blend;
    world.environmentRotation.y=a[4]+(b[4]-a[4])*blend+studioSweep;
    fog.density=a[5]+(b[5]-a[5])*blend;
    renderer.toneMappingExposure=a[6]+(b[6]-a[6])*blend;
    palette.lamella.envMapIntensity = .15 + .89 * entryLight;
    source.group.rotation.y = -.014 * entrance + .037 * (pointer.x * .61 + Math.sin(t * .63) * .39) * entrance;
    source.group.rotation.x = -.011 * entrance + .038 * pointer.y * entrance;
    const twist = ease(.033,.065,p);
    for (const band of source.bands) band.morphTargetInfluences![0] = twist;
    rootMesh.morphTargetInfluences![0] = twist;
    source.bands[0].rotation.y = -.12 * twist;
    source.bands[1].rotation.x = .23 * twist;
    source.bands[1].position.set(.025 * twist, -.083 * twist, -.17 * twist);
    source.detail.position.z = -.245 * twist;
    source.detail.visible = p < .079;
    if (source.detail.visible) source.illuminate(travel, t);

    passages.update(p);
    if (nerves.group.visible) nerves.update(t,p);
    if (loop.group.visible) loop.update(t,p);
    if (core.group.visible) core.update(t,p,pointer.x,pointer.y);
    const fiberDepth = ease(.853, .895, p);
    const fiberSpread = 1 - .92 * fiberDepth;
    recedingMetal.opacity = (.09+.48*ease(.687,.756,p)) * (1 - ease(.858, .891, p));
    filaments.scale.set(fiberSpread, fiberSpread, 1);
    filaments.position.set(1.36 * (1 - fiberSpread), -.02 * (1 - fiberSpread), -22 * fiberDepth);
    closing.bands[0].position.set(-.36 * (1 - join), .39 * (1 - join), -.26 * (1 - join));
    closing.bands[1].position.set(.58 * (1 - join), -.43 * (1 - join), .47 * (1 - join));
    closing.group.rotation.y = (.64 * (1 - join)) + .072 * Math.sin(t * .46);
    closing.group.rotation.x = .32 * (1 - join);
    closing.detail.position.z = -.19 * (1 - join);
    if (closing.group.visible) closing.illuminate(1 - join);
    recall.position.copy(closing.group.position);
    recall.position.z += 1.7 * (1 - join);
    for (let i = 0; i < memory.length; i++) {
      memory[i].scale.setScalar(Math.max(.012, (1 - join) * (1.16 + i * .095)));
      memory[i].rotation.set(join * (2.8 - .4 * i), join * (1.7 + .33 * i), join * .8);
    }
    renderer.render(world, camera);
    lastPaint = ms;
  }

  function draw(ms: number) {
    frame = 0;
    if (disposed || lost || document.hidden) return;
    const opening = scroll.index <= 1;
    const idleMotion = scroll.index < 7;
    const settling = renderedProgress !== scroll.progress;
    const spacing = opening ? (settling ? (quality === qualities[0] ? 24 : 14) : 30) : (quality === qualities[0] ? 49 : 26);
    if (demand || (idleMotion || settling) && ms - lastPaint >= spacing) {
      const elapsed = ms - last;
      if ((demand || opening) && last && elapsed > 0 && elapsed < 750) {
        if (elapsed > 28) poor++;
        cadence++;
      }
      if (cadence >= 24) {
        if (poor / cadence > .43 && dprLimit > minimumDpr) {
          dprLimit = Math.max(minimumDpr, dprLimit * .83);
          resize();
        }
        cadence = poor = 0;
      }
      try {
        const firstPaint = lastPaint === 0;
        const dt = firstPaint ? 1 / 60 : Math.min(.064,Math.max(.001,(ms - lastPaint) / 1000));
        layout(ms, dt);
        if (firstPaint) onReady();
      }
      catch {
        lost = true;
        onFailure();
        return;
      }
      demand = false;
    }
    last = ms;
    if ((idleMotion || renderedProgress !== scroll.progress) && !frame) frame = requestAnimationFrame(draw);
  }

  function invalidate() {
    if (disposed || lost || document.hidden) return;
    demand = true;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function track(event: PointerEvent) {
    if (event.pointerType === 'touch' || (scroll.index !== 0 && scroll.index !== 4)) return;
    pointerTarget.x = (event.clientX / innerWidth - .5) * 2;
    pointerTarget.y = (event.clientY / innerHeight - .5) * 2;
    invalidate();
  }

  function resetPointer() {
    pointerTarget.x = pointerTarget.y = 0;
    invalidate();
  }

  function visibility() {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      last = 0;
      invalidate();
    }
  }

  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    onFailure();
  }

  function contextRestored() {
    lost = false;
    last = lastPaint = cadence = poor = 0;
    resize();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', track, { passive: true });
  document.documentElement.addEventListener('pointerleave', resetPointer);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', contextRestored);
  resize();

  return {
    invalidate,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', track);
      document.documentElement.removeEventListener('pointerleave', resetPointer);
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('webglcontextrestored', contextRestored);
      world.traverse((object) => {
        if (object instanceof InstancedMesh) object.dispose();
        if (object instanceof Mesh || object instanceof Points) object.geometry.dispose();
        if (object instanceof Points) object.material.dispose();
      });
      Object.values(palette).forEach((material) => material.dispose());
      recedingMetal.dispose();
      passages.dispose();
      nerves.dispose();
      loop.dispose();
      core.dispose();
      backlight.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
