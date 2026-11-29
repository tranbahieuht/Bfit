import {
  ACESFilmicToneMapping, BufferGeometry, DirectionalLight, Float32BufferAttribute, FogExp2, Group, HemisphereLight, InstancedMesh,
  Mesh, PerspectiveCamera, Points, PointsMaterial, Scene, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { ease, placeCamera } from './camera';
import { atmosphere } from './atmosphere';
import { connectivePassages, neuralEnvironment } from './anatomy';
import { advanceSpring, openingCues, openingDuration, type OpeningCues } from './entry-motion';
import { banaSculpture, livingLoop, timeArchitecture } from './forms';
import { randomSequence } from './geometry';
import { livingField } from './living-field';
import { lightStudio, materials } from './materials';
import { loadOpeningDNA, loadOpeningLogo, type OpeningQuality } from './opening-assets';
import { openingLook, prepareFoil } from './opening-look';
import { followScroll, openingPose } from './opening-motion';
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
type WorldCallbacks = {
  ready(progress: number): boolean;
  failure(): void;
  opening(cues: OpeningCues | null, dt: number): void;
};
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

export function createWorld(canvas: HTMLCanvasElement, scroll: ScrollState, callbacks: WorldCallbacks) {
  const preferredQuality = initialQuality();
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: preferredQuality !== qualities[0], powerPreference: 'default',
  });
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = Boolean(gpuInfo && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)));
  const quality = software ? qualities[0] : preferredQuality;
  const detailed = quality === qualities[2];
  const fluid = quality !== qualities[0] && matchMedia('(pointer: fine)').matches;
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
  const finishMotion = { value: new Vector4(1, 0, 1, 0) };
  const helixMotion = { value: new Vector3(0, -1, 0) };
  const palette = materials(logoLight, helixMotion);
  const internalLight = [palette.pearl, palette.openingThreads, palette.openingFineThreads].map((material) =>
    ({ material, color: material.color.clone(), emissive: material.emissiveIntensity }));
  const key = new DirectionalLight(0xf8f8f8, 1.24);
  key.position.set(-3.9, 4.8, 4.6);
  const strip = new DirectionalLight(0xe4e4e4, .45);
  strip.position.set(4.4, -.8, 3.5);
  const rim = new DirectionalLight(0xf2f2f2, 1.19);
  rim.position.set(0, 4, -3.3);
  world.add(key, strip, rim, new HemisphereLight(0xd4d4d4, 0x222222, .48));

  const source = logo(palette, quality, true);
  const studioField = livingField(detailed, true);
  const radiance = openingLook(invalidate, finishMotion);
  source.bands.forEach((band, index) => {
    prepareFoil(band.geometry);
    band.material = radiance.materials[index];
  });
  const { group: rails, rootMesh, groove } = dna(palette, quality);
  const passages = connectivePassages(palette,quality);
  const nerves = neuralEnvironment(palette,quality);
  const loop = timeArchitecture(palette,quality);
  const core = banaSculpture(palette,quality);
  const living = livingLoop(palette, quality);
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
  world.add(backlight.group, studioField.group, source.group, rails, passages.group, nerves.group, loop.group,
    core.group, living.group, filaments, closing.group, recall, atmosphericDust);
  const preparation = [
    [rails, .010, .040], [passages.group, .024, .208], [nerves.group, .134, .222],
    [loop.group, .298, .366], [core.group, .431, .522], [living.group, .691, .790],
    [closing.group, .770, .866],
  ] as const;
  const prepared = new Set<Group>();
  let preparationHandle = 0;

  let frame = 0;
  let disposed = false;
  let lost = false;
  let revealed = false;
  let firstPaintTime = 0;
  let openingStarted: number | undefined;
  let previousNeural = 1;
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
  const pointer = { x: { value: 0, velocity: 0 }, y: { value: 0, velocity: 0 } };
  let narrow = false;
  let viewportHeight = 0;
  const delivery: OpeningQuality = detailed ? 'studio' : 'compact';
  let pendingLogo: Awaited<ReturnType<typeof loadOpeningLogo>> | undefined;
  let pendingDNA: Awaited<ReturnType<typeof loadOpeningDNA>> | undefined;
  let biological: Awaited<ReturnType<typeof loadOpeningDNA>> | undefined;
  let deliveryLogo = false;
  let requestedDNA = false;

  void loadOpeningLogo(delivery).then((geometry) => {
    if (disposed) geometry.forEach((band) => band.dispose());
    else {
      geometry.forEach(prepareFoil);
      pendingLogo = geometry;
      invalidate();
    }
  }).catch(() => {});
  function requestDNA() {
    requestedDNA = true;
    void loadOpeningDNA(delivery, helixMotion).then(async (model) => {
      if (!disposed) {
        try {
          await renderer.compileAsync(model.group, camera, world);
          if (!disposed) {
            pendingDNA = model;
            invalidate();
            return;
          }
        } catch { /* Keep the procedural rails when the delivered model cannot compile. */ }
      }
      model.dispose();
    }).catch(() => {});
  }

  function prepareNextShot(progress: number) {
    if (software || preparationHandle || !window.requestIdleCallback) return;
    const upcoming = preparation.find(([group, approach, entrance]) =>
      progress >= approach && progress < entrance && !prepared.has(group));
    if (!upcoming) return;
    preparationHandle = window.requestIdleCallback(() => {
      preparationHandle = 0;
      const [group, approach, entrance] = upcoming;
      if (disposed || lost || document.hidden || renderedProgress < approach || renderedProgress >= entrance) return;
      prepared.add(group);
      void renderer.compileAsync(group, camera, world).catch(() => {});
    });
  }

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    viewportHeight = h;
    narrow = w / h < .88;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const ratio = Math.min(window.devicePixelRatio || 1, dprLimit, Math.sqrt(3_500_000 / (w * h)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    backlight.resize(camera.aspect, ratio);
    studioField.resize(ratio);
    core.resize(ratio);
    invalidate();
  }

  function layout(ms: number, dt: number) {
    seconds += dt;
    const t = seconds;
    const p = Number.isNaN(renderedProgress) ? scroll.progress : followScroll(renderedProgress, scroll.progress, dt);
    renderedProgress = p;
    if (!requestedDNA && p < .349 && (p >= .010 || t > 3.15)) requestDNA();
    // Swap delivery meshes while their close-up surfaces are outside the camera's current shot.
    if (pendingLogo && (p < .021 || p >= .087)) {
      source.bands.forEach((band, i) => {
        band.geometry.dispose();
        band.geometry = pendingLogo![i];
        band.updateMorphTargets();
      });
      pendingLogo = undefined;
      deliveryLogo = true;
    }
    if (pendingDNA && (p < .038 || p >= .349)) {
      biological = pendingDNA;
      pendingDNA = undefined;
      world.add(biological.group);
    }
    const useCycles = radiance.update(p);
    canvas.dataset.openingLight = useCycles ? 'cycles' : 'webgl';
    canvas.dataset.openingMesh = deliveryLogo ? delivery : 'fallback';
    canvas.dataset.dnaMesh = biological ? delivery : 'fallback';
    // Keep the still in place during the short initial decode window, then start from the same clock as the canvas.
    if (!revealed && (useCycles || p >= .018 || ms - firstPaintTime >= 480)) {
      revealed = true;
      if (callbacks.ready(p)) openingStarted = ms;
    }
    const elapsed = openingStarted === undefined ? openingDuration : (ms - openingStarted) / 1000;
    if (p >= .005 || elapsed >= openingDuration) openingStarted = undefined;
    const cues = openingStarted === undefined ? null : openingCues(elapsed);
    if (revealed) callbacks.opening(cues, dt);
    const pointerActive = p < .055 || scroll.index === 4;
    advanceSpring(pointer.x, pointerActive ? pointerTarget.x : 0, dt, 8.9, .89);
    advanceSpring(pointer.y, pointerActive ? pointerTarget.y : 0, dt, 8.2, .91);
    const px = pointer.x.value, py = pointer.y.value;
    const join = ease(.880, .907, p);
    const entrance = 1 - ease(.016, .044, p);
    const cameraSway = Math.sin(t * .137 + .19 * Math.sin(t * .29)) * (.34 - .19 * entrance);
    placeCamera(camera, p, px * (.66 - .14 * entrance) + cameraSway,
      py * (1 - .22 * entrance) + .045 * entrance * Math.sin(t * .22), narrow, !!biological, viewportHeight);
    source.group.visible = p < .087;
    rails.visible = !biological && p >= .036 && p < .349;
    groove.visible = !biological && p > .071 && p < .276;
    if (biological) {
      biological.group.visible = p >= .041 && p < .349;
      biological.light.value = .51 + .40 * ease(.054, .106, p);
      biological.growth.value = .14 + 2.36 * ease(.039, .061, p)
        + 8.6 * ease(.055, .090, p) + 11 * ease(.082, .126, p);
      biological.ligatureGrowth.value = biological.growth.value - 4.9 * (1 - ease(.079, .105, p));
    }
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
    const neural = cues?.neural ?? 1;
    const studioLight = cues?.studio ?? 1;
    helixMotion.value.set(middle, 1.4 + 16.8 * passage + .65 * middle * Math.sin(t * .72), t);
    logoLight.value.set(p > .867 ? 1 - join : travel, t);
    finishMotion.value.set(entrance, t, cues?.metal ?? 1, px);
    backlight.update(t, px, py, studioLight * (1 - ease(.022,.058,p)),
      ease(.056,.098,p) * (1 - ease(.215,.282,p)), .80 * ease(.89,.916,p) * (1 - ease(.94,.962,p)), p, camera);
    studioField.group.position.z = -.52 * ease(.016, .063, p);
    studioField.update(t, neural * (1 - ease(.030, .065, p)), px, py);
    const studioSweep = entrance * (.082 * Math.sin(t * .19) + .074 * px) + middle * .03 * Math.sin(t * .53);
    let shot=0;
    while(shot<studio.length-2 && p>studio[shot+1][0]) shot++;
    const a=studio[shot];
    const b=studio[shot+1];
    const blend=ease(a[0],b[0],p);
    key.intensity=a[1]+(b[1]-a[1])*blend + entrance * .16 * Math.sin(t * .23);
    rim.intensity=a[2]+(b[2]-a[2])*blend + entrance * .19 * Math.sin(t * .32 + 1.07);
    strip.intensity=a[3]+(b[3]-a[3])*blend;
    key.position.set(-3.9 + entrance * (.82 * Math.sin(t * .21) + .74 * px), 4.8 + .67 * entrance * py, 4.6);
    rim.position.set(1.26 * entrance * Math.sin(t * .157 + .9), 4, -3.3);
    strip.position.set(4.4 + .45 * px * entrance, -.8 - .45 * py * entrance, 3.5);
    world.environmentRotation.y=a[4]+(b[4]-a[4])*blend+studioSweep;
    fog.density=a[5]+(b[5]-a[5])*blend;
    renderer.toneMappingExposure=a[6]+(b[6]-a[6])*blend;
    palette.lamella.envMapIntensity = .15 + .89 * entryLight;
    const pose = openingPose(p);
    source.group.rotation.y = pose.restYaw + (.023 * px + .006 * Math.sin(t * .29)) * entrance;
    source.group.rotation.x = pose.restPitch + .018 * py * entrance;
    source.group.position.y = .011 * entrance * Math.sin(t * .36 + .20 * Math.sin(t * .166));
    source.group.scale.setScalar(1 + .0038 * entrance * Math.sin(t * .41));
    const twist = pose.aperture;
    for (const band of source.bands) band.morphTargetInfluences![0] = twist;
    rootMesh.morphTargetInfluences![0] = twist;
    source.bands[0].rotation.y = pose.crownYaw;
    source.bands[1].rotation.x = pose.heelPitch;
    source.bands[1].position.set(...pose.heelOffset);
    source.detail.position.z = -.245 * twist;
    source.detail.visible = p < .079 && neural > .027;
    if (neural !== previousNeural) {
      for (const { material, color, emissive } of internalLight) {
        material.color.copy(color).multiplyScalar(neural);
        material.emissiveIntensity = emissive * neural;
      }
      previousNeural = neural;
    }
    if (source.detail.visible) source.illuminate(travel, t);

    passages.update(p, !biological);
    if (nerves.group.visible) nerves.update(t,p);
    if (loop.group.visible) loop.update(t,p);
    if (core.group.visible) core.update(t,p,px,py);
    living.update(t, p, narrow);
    const fiberDepth = ease(.853, .895, p);
    const fiberSpread = 1 - .92 * fiberDepth;
    const clearLoop = ease(.797, .836, p) * (1 - ease(.850, .880, p));
    recedingMetal.opacity = (.09 + .48 * ease(.687, .756, p)) * (1 - ease(.858, .891, p)) * (1 - .68 * clearLoop);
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
    prepareNextShot(p);
    lastPaint = ms;
  }

  function draw(ms: number) {
    frame = 0;
    if (disposed || lost || document.hidden) return;
    const opening = scroll.index <= 1;
    const idleMotion = scroll.index < 7;
    const settling = renderedProgress !== scroll.progress;
    const spacing = opening ? (fluid ? 14 : settling ? 24 : 30) : (quality === qualities[0] ? 49 : 26);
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
        if (firstPaint) firstPaintTime = ms;
        const dt = firstPaint ? 1 / 60 : Math.min(.064,Math.max(.001,(ms - lastPaint) / 1000));
        layout(ms, dt);
      }
      catch {
        lost = true;
        callbacks.failure();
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
    callbacks.failure();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', track, { passive: true });
  document.documentElement.addEventListener('pointerleave', resetPointer);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', contextLost);
  resize();

  return {
    invalidate,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      if (preparationHandle) window.cancelIdleCallback(preparationHandle);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', track);
      document.documentElement.removeEventListener('pointerleave', resetPointer);
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('webglcontextlost', contextLost);
      if (biological) {
        world.remove(biological.group);
        biological.dispose();
      }
      pendingLogo?.forEach((band) => band.dispose());
      pendingDNA?.dispose();
      radiance.dispose();
      studioField.dispose();
      core.dispose();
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
      living.dispose();
      backlight.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
