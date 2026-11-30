import {
  ACESFilmicToneMapping, DirectionalLight, FogExp2, Group, HemisphereLight, InstancedMesh,
  Mesh, PerspectiveCamera, Points, Scene, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { ease, placeCamera } from './camera';
import { atmosphere } from './atmosphere';
import { connectivePassages, neuralEnvironment } from './anatomy';
import { cosmicControls, qualityGovernor, type QualityLevel } from './cosmic-controls';
import { advanceSpring, openingCues, openingDuration, type OpeningCues } from './entry-motion';
import { banaExit, banaSculpture, livingLoop, timeArchitecture } from './forms';
import { livingField } from './living-field';
import { lightStudio, materials } from './materials';
import { loadOpeningDNA, loadOpeningLogo, type OpeningQuality } from './opening-assets';
import { openingLook, prepareFoil } from './opening-look';
import { followScroll, openingPose } from './opening-motion';
import { connectiveFibers, dna, logo, type Quality } from './sculptures';
import { createSpectrum } from './spectrum';
import { spatialAssets } from './spatial-assets';
import { currents } from './currents';
import { displayClock, gpuClock } from './frame-clock';
import { warmPrograms } from './prewarm';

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

type ScrollState = { progress: number; index: number; navigation?: boolean };
type WorldCallbacks = {
  syncScroll(): void;
  present(progress: number): void;
  ready(progress: number): boolean;
  failure(): void;
  opening(cues: OpeningCues | null, dt: number): void;
};
const qualities: Quality[] = ([
  { detail: 18, sides: 8, branches: 9, threads: 12, dpr: 1 },
  { detail: 27, sides: 11, branches: 15, threads: 19, dpr: 1.35 },
  { detail: 42, sides: 14, branches: 22, threads: 30, dpr: 1.8 },
] as Quality[]).map((quality) => ({
  ...quality,
  detail: Math.max(12, Math.round(quality.detail*cosmicControls.geometryDetail)),
  sides: Math.max(6, Math.round(quality.sides*cosmicControls.geometryDetail)),
  branches: Math.max(5, Math.round(quality.branches*cosmicControls.geometryDetail)),
  threads: Math.max(6, Math.round(quality.threads*cosmicControls.geometryDetail)),
}));

function initialQuality(): QualityLevel {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 6;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const processors = navigator.hardwareConcurrency || 4;
  if (connection?.saveData || memory <= 2 || processors <= 3) return 0;
  return matchMedia('(pointer: coarse)').matches || memory < 6 || processors < 6 ? 1 : 2;
}

function deferredShot<T extends { group: Group; dispose?: () => void }>(world: Scene, factory: () => T) {
  let shot: T | undefined;
  function prepare() {
    if (!shot) {
      shot = factory();
      shot.group.visible = false;
      world.add(shot.group);
    }
    return shot;
  }
  return {
    prepare,
    select(visible: boolean) {
      if (visible) prepare();
      if (shot) shot.group.visible = visible;
      return visible ? shot : undefined;
    },
    dispose() { shot?.dispose?.(); },
  };
}

export function createWorld(canvas: HTMLCanvasElement, scroll: ScrollState, callbacks: WorldCallbacks) {
  const preferredQuality = initialQuality();
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: preferredQuality !== 0, powerPreference: 'default',
  });
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = Boolean(gpuInfo && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)));
  const highest = software ? 0 : preferredQuality;
  const quality = qualities[highest];
  const detailed = highest === 2;
  const governor = qualityGovernor(highest, software);
  const display = displayClock();
  const gpu = gpuClock(gl);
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
  const spectrum = createSpectrum();
  const colors = spectrum.uniforms;
  const palette = materials(logoLight, helixMotion, colors);
  const internalLight = [palette.pearl, palette.openingThreads, palette.openingFineThreads].map((material) =>
    ({ material, color: material.color.clone(), emissive: material.emissiveIntensity }));
  const key = new DirectionalLight(0xf8f8f8, 1.24);
  key.position.set(-3.9, 4.8, 4.6);
  const strip = new DirectionalLight(0xe4e4e4, .45);
  strip.position.set(4.4, -.8, 3.5);
  const rim = new DirectionalLight(0xf2f2f2, 1.19);
  rim.position.set(0, 4, -3.3);
  world.add(key, strip, rim, new HemisphereLight(0xced9ec, 0x1a1d32, .35));

  const source = logo(palette, detailed ? qualities[1] : quality, true);
  const studioField = livingField(detailed, true, colors);
  const radiance = openingLook(invalidate, finishMotion);
  source.bands.forEach((band, index) => {
    prepareFoil(band.geometry);
    band.material = radiance.materials[index];
  });
  const rails = deferredShot(world, () => dna(palette, quality));
  const passages = deferredShot(world, () => connectivePassages(palette, quality, colors, helixMotion));
  const nerves = deferredShot(world, () => neuralEnvironment(palette, quality, colors));
  const loop = deferredShot(world, () => timeArchitecture(palette, quality, colors));
  const core = deferredShot(world, () => banaSculpture(palette, quality, colors));
  const living = deferredShot(world, () => livingLoop(palette, quality));
  const recedingMetal = palette.graphite.clone();
  recedingMetal.transparent = true;
  recedingMetal.depthWrite = false;
  const fibers = deferredShot(world, () => ({ group: connectiveFibers(recedingMetal, quality, banaExit) }));
  const arrival = deferredShot(world, () => {
    const closing = logo(palette, quality);
    closing.group.position.set(1.63, .02, -91.2);
    return { group: new Group().add(closing.group), closing };
  });
  const backlight = atmosphere(colors, invalidate);
  const assets = spatialAssets(renderer,camera,world,colors,invalidate);
  const streams = currents(colors);
  world.add(backlight.group, streams.group, studioField.group, source.group);
  const preparation = [
    ['passages', passages, 0, .052], ['time-bridge', loop, .075, .366],
    ['bana-exit', fibers, .157, .539], ['return-loop', living, .250, .790],
    ['return-logo', arrival, .300, .866],
  ] as const;
  const prepared = new Set<object>();
  let preparationHandle = 0;
  let compiling = false;

  let frame = 0;
  let disposed = false;
  let lost = false;
  let revealed = false;
  let firstPaintTime = 0;
  let openingStarted: number | undefined;
  let previousNeural = 1;
  let lastPaint = 0;
  let demand = true;
  let seconds = 0;
  let detail: number = governor.mode.secondary;
  let renderedProgress = NaN;
  const pointerTarget = { x: 0, y: 0 };
  const pointer = { x: { value: 0, velocity: 0 }, y: { value: 0, velocity: 0 } };
  let narrow = false;
  let viewportHeight = 0;
  let renderWidth = 0;
  let renderHeight = 0;
  let resolutionPending = 0;
  let lastInput = -Infinity;
  let lastTarget = NaN;
  const delivery: OpeningQuality = detailed ? 'studio' : 'compact';
  let pendingLogo: Awaited<ReturnType<typeof loadOpeningLogo>> | undefined;
  let pendingDNA: Awaited<ReturnType<typeof loadOpeningDNA>> | undefined;
  let biological: Awaited<ReturnType<typeof loadOpeningDNA>> | undefined;
  let deliveryLogo = false;
  let requestedDNA = false;
  let previousCycles: boolean | undefined;
  let previousLogo: boolean | undefined;
  let previousDna: boolean | undefined;
  let previousSubject = '';
  let poseProgress = -1;
  let pose = openingPose(0);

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
    const start = performance.now();
    void loadOpeningDNA(helixMotion, colors).then(async (model) => {
      if (!disposed) {
        try {
          const linked = performance.now();
          performance.measure('bfit:body:load-and-decode',{start,end:linked});
          await warmPrograms(renderer,camera,world,model.group,()=>disposed || lost);
          if (!disposed) {
            performance.measure('bfit:body:compile',{start:linked,end:performance.now()});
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
    if (software || document.hidden || preparationHandle || compiling || !window.requestIdleCallback || !revealed) return;
    const resting = progress < .006 && seconds > 1.05 && openingStarted === undefined;
    const upcoming = preparation.find(([,shot, approach, entrance]) => !prepared.has(shot)
      && (resting || progress >= approach && progress < entrance));
    if (!upcoming) return;
    preparationHandle = window.requestIdleCallback((deadline) => {
      preparationHandle = 0;
      const [name,shot, , stop] = upcoming;
      if (disposed || lost || document.hidden || renderedProgress >= stop) return;
      if (deadline.timeRemaining() < 3) return;
      prepared.add(shot);
      compiling = true;
      const build = performance.now();
      const group = shot.prepare().group;
      performance.measure(`bfit:${name}:build`,{start:build,end:performance.now()});
      void warmPrograms(renderer,camera,world,group,()=>disposed || lost)
        .catch(() => {}).finally(() => { compiling = false; });
    });
  }

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    viewportHeight = h;
    narrow = w / h < .88;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const dprLimit = (software ? .84 : quality.dpr) * governor.scale;
    const ratio = Math.min(window.devicePixelRatio || 1, dprLimit, Math.sqrt(3_500_000 / (w * h)));
    if (w !== renderWidth || h !== renderHeight || renderer.getPixelRatio() !== ratio) {
      renderWidth = w;
      renderHeight = h;
      renderer.setDrawingBufferSize(w, h, ratio);
    }
    canvas.dataset.atmosphereSize = backlight.resize(w, h, ratio, governor.mode);
    canvas.dataset.visualQuality = governor.mode.name;
    studioField.resize(ratio);
    invalidate();
  }

  function layout(ms: number, dt: number, ambientStep: number) {
    seconds += ambientStep;
    const t = seconds * cosmicControls.motionIntensity;
    detail += (governor.mode.secondary - detail) * -Math.expm1(-dt / .42);
    const p = Number.isNaN(renderedProgress) ? scroll.progress : followScroll(renderedProgress, scroll.progress, dt, scroll.navigation);
    callbacks.present(p);
    renderedProgress = p;
    spectrum.update(p, t, detail);
    if (!requestedDNA && (p < .349 || p >= .88)) requestDNA();
    // Swap delivery meshes while their close-up surfaces are outside the camera's current shot.
    if (pendingLogo && (!revealed || p >= .087)) {
      source.bands.forEach((band, i) => {
        band.geometry.dispose();
        band.geometry = pendingLogo![i];
        band.updateMorphTargets();
      });
      pendingLogo = undefined;
      deliveryLogo = true;
    }
    if (pendingDNA && (p < .036 || p >= .349)) {
      biological = pendingDNA;
      pendingDNA = undefined;
      world.add(biological.group);
    }
    const useCycles = radiance.update(p);
    if (previousCycles !== useCycles) canvas.dataset.openingLight = (previousCycles = useCycles) ? 'cycles' : 'webgl';
    if (previousLogo !== deliveryLogo) canvas.dataset.openingMesh = (previousLogo = deliveryLogo) ? delivery : 'fallback';
    if (previousDna !== Boolean(biological)) canvas.dataset.dnaMesh = (previousDna = Boolean(biological)) ? 'universe' : 'fallback';
    // Keep the still in place during the short initial decode window, then start from the same clock as the canvas.
    const openingWait = ms - firstPaintTime;
    const heroPrepared = deliveryLogo && (useCycles || openingWait >= 200);
    if (!revealed && (heroPrepared || p >= .018 || openingWait >= 480)) {
      revealed = true;
      if (callbacks.ready(p)) openingStarted = seconds;
    }
    const elapsed = openingStarted === undefined ? openingDuration : seconds - openingStarted;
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
    streams.update(t, p, px, py, detail, dt);
    const { live: mesh, ready } = assets.update(t,p,detail,renderer.getPixelRatio());
    const subject = mesh.bana ? 'bana' : mesh.time ? 'time' : mesh.mind ? 'mind' : biological && p>.041 && p<.349 ? 'body' : '';
    if (subject !== previousSubject) canvas.dataset.spatialSubject = previousSubject = subject;
    const bodyPresence = 1-.93*ease(.230,.344,p);
    source.group.visible = p < .087;
    const helix = rails.select(!biological && p >= .036 && p < .349 && bodyPresence > .035);
    if (helix) helix.groove.visible = p > .071 && p < .276 && detail > .60;
    palette.lamella.opacity = .82*bodyPresence;
    palette.membrane.opacity = .72*bodyPresence;
    if (biological) {
      biological.group.visible = p >= .041 && p < .349 && bodyPresence > .030;
      biological.light.value = .51 + .40 * ease(.054, .106, p);
      biological.growth.value = .14 + 2.36 * ease(.039, .061, p)
        + 8.6 * ease(.055, .090, p) + 11 * ease(.082, .126, p);
      biological.ligatureGrowth.value = biological.growth.value - 4.9 * (1 - ease(.079, .105, p));
      if (biological.group.visible) biological.updateVisibility(bodyPresence);
    }
    const neuralScene = nerves.select(p > .222 && p < .510 && !ready.mind);
    const timeScene = loop.select(p > .366 && p < .656);
    const bana = core.select(p > .522 && p < .797 && !ready.bana);
    const filaments = fibers.select(p > .539 && p < .899)?.group;
    const closing = arrival.select(p > .867)?.closing;

    const entryLight = ease(.044,.097,p);
    const travel = ease(.005,.069,p);
    const passage = ease(.048,.157,p);
    const middle = ease(.064,.097,p) * (1 - ease(.219,.281,p));
    const neural = cues?.neural ?? 1;
    const studioLight = cues?.studio ?? 1;
    helixMotion.value.set(middle, 1.4 + 16.8 * passage + middle * (1.11*Math.sin(t*.64)+.43*Math.cos(t*.31)), t);
    logoLight.value.set(p > .867 ? 1 - join : travel, t);
    finishMotion.value.set(entrance, t, cues?.metal ?? 1, px);
    studioField.group.position.z = -.52 * ease(.016, .063, p);
    studioField.update(t, .22 * neural * (1 - ease(.030, .065, p)), px, py);
    const studioSweep = (.081 * Math.sin(t * .17 + .4) + .039 * Math.sin(t * .071 + 2.6))
      * (.44 + .56*entrance) + entrance * .068 * px + middle * .03 * Math.sin(t * .53);
    let shot=0;
    while(shot<studio.length-2 && p>studio[shot+1][0]) shot++;
    const a=studio[shot];
    const b=studio[shot+1];
    const blend=ease(a[0],b[0],p);
    const tint = ease(.049,.088,p) * (1-ease(.856,.913,p));
    key.intensity=cosmicControls.lightingIntensity * (a[1]+(b[1]-a[1])*blend + entrance * .16 * Math.sin(t * .23))*(1-.23*tint);
    rim.intensity=cosmicControls.lightingIntensity * (a[2]+(b[2]-a[2])*blend + entrance * .19 * Math.sin(t * .32 + 1.07))*(1+.27*tint);
    strip.intensity=cosmicControls.lightingIntensity * (a[3]+(b[3]-a[3])*blend)*(1+.33*tint);
    key.color.setRGB(.966,.954,.937).lerp(colors.chromaLight.value, .26*tint + .10*entrance);
    rim.color.setRGB(.75,.83,.99).lerp(colors.chromaEdge.value, .24 + .56*tint + .09*entrance*Math.sin(t*.141+1.13));
    strip.color.setRGB(.76,.86,.97).lerp(colors.chromaBody.value, .21 + .72*tint);
    fog.color.copy(colors.chromaFloor.value).lerp(colors.chromaShadow.value, .033);
    palette.synapse.color.copy(colors.chromaLight.value);
    palette.synapse.emissive.copy(colors.chromaEdge.value);
    palette.synapse.emissiveIntensity = .29 + .66*colors.chromaMotion.value.z;
    key.position.set(-3.9 + entrance * (.82 * Math.sin(t * .21) + .74 * px), 4.8 + .67 * entrance * py, 4.6);
    rim.position.set(1.26 * entrance * Math.sin(t * .157 + .9), 4, -3.3);
    strip.position.set(4.4 + .45 * px * entrance, -.8 - .45 * py * entrance, 3.5);
    world.environmentRotation.y=a[4]+(b[4]-a[4])*blend+studioSweep;
    fog.density=a[5]+(b[5]-a[5])*blend;
    renderer.toneMappingExposure=cosmicControls.exposure * (a[6]+(b[6]-a[6])*blend);
    palette.lamella.envMapIntensity = .15 + .89 * entryLight;
    if (p !== poseProgress) {
      poseProgress = p;
      pose = openingPose(p);
    }
    source.group.rotation.y = pose.restYaw + (.023 * px + .006 * Math.sin(t * .29)) * entrance;
    source.group.rotation.x = pose.restPitch + .018 * py * entrance;
    const twist = pose.aperture;
    for (const band of source.bands) band.morphTargetInfluences![0] = twist;
    if (helix) helix.rootMesh.morphTargetInfluences![0] = twist;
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

    passages.select(p > .029 && p < .601)?.update(t,p,detail,biological?.growth.value);
    neuralScene?.update(t,p,detail,1-.85*ease(.472,.551,p));
    timeScene?.update(t,p,detail,!ready.time);
    bana?.update(t,p,px,py,detail,1-.95*ease(.704,.797,p));
    living.select(p > .790 && p < .876)?.update(t, p, narrow);
    const fiberDepth = ease(.853, .895, p);
    const fiberSpread = 1 - .92 * fiberDepth;
    const clearLoop = ease(.797, .836, p) * (1 - ease(.850, .880, p));
    recedingMetal.opacity = (.08 + .28 * ease(.687, .756, p)) * (1 - ease(.832, .875, p))
      * (1 - .68 * clearLoop) * ease(.665,.735,p);
    if (filaments) {
      filaments.scale.set(fiberSpread, fiberSpread, 1);
      filaments.position.set(1.36 * (1 - fiberSpread), -.02 * (1 - fiberSpread), -22 * fiberDepth);
    }
    if (closing) {
      closing.bands[0].position.set(-.36 * (1 - join), .39 * (1 - join), -.26 * (1 - join));
      closing.bands[1].position.set(.58 * (1 - join), -.43 * (1 - join), .47 * (1 - join));
      closing.group.rotation.y = (.56 * (1 - join)) + .034 * Math.sin(t * .39);
      closing.group.rotation.x = .27 * (1 - join);
      closing.detail.position.z = -.19 * (1 - join);
      closing.illuminate(1 - join,t);
    }
    backlight.update(seconds, p, px, py, studioLight, camera, spectrum.density);
    gpu.begin();
    try { renderer.render(world, camera); }
    finally { gpu.end(); }
    prepareNextShot(p);
    lastPaint = ms;
  }

  function draw(ms: number) {
    frame = 0;
    if (disposed || lost || document.hidden) return;
    callbacks.syncScroll();
    if (scroll.progress !== lastTarget) {
      lastTarget = scroll.progress;
      lastInput = ms;
    }
    display.step(ms);
    const moving = renderedProgress !== scroll.progress;
    const divisor = Math.max(governor.divisor, scroll.index === 7 && !moving ? 2 : 1);
    if (resolutionPending && (ms - lastInput > 140 || ms - resolutionPending > 1600)) {
      resolutionPending = 0;
      resize();
    }
    if (demand || display.due(divisor)) {
      demand = false;
      try {
        const cpuStart = performance.now();
        const firstPaint = lastPaint === 0;
        if (firstPaint && !revealed) firstPaintTime = ms;
        const ambientStep = firstPaint ? 1 / 60 : Math.max(.001,(ms - lastPaint) / 1000);
        const gap = display.elapsedSinceRender;
        layout(ms, Math.min(.073,ambientStep), ambientStep);
        display.rendered();
        const previousScale = governor.scale;
        if (!firstPaint && (divisor === governor.divisor) &&
            governor.sample(ms, display.interval, gap, performance.now() - cpuStart, gpu.cost)) {
          canvas.dataset.frameDivisor = String(governor.divisor);
          if (previousScale !== governor.scale && moving) resolutionPending ||= ms;
          else resize();
        }
      }
      catch {
        lost = true;
        callbacks.failure();
        return;
      }
    }
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function invalidate() {
    if (disposed || lost || document.hidden) return;
    demand = true;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function track(event: PointerEvent) {
    if (!event.isPrimary || (scroll.index !== 0 && scroll.index !== 4)) return;
    const response = event.pointerType === 'touch' ? .36 : 1;
    pointerTarget.x = (event.clientX / innerWidth - .5) * 2 * response;
    pointerTarget.y = (event.clientY / innerHeight - .5) * 2 * response;
  }

  function resetPointer() {
    pointerTarget.x = pointerTarget.y = 0;
  }

  function releaseTouch(event: PointerEvent) {
    if (event.pointerType === 'touch' && event.isPrimary) resetPointer();
  }

  function visibility() {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      lastPaint = 0;
      display.reset();
      gpu.reset();
      governor.reset();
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
  window.addEventListener('pointerdown', track, { passive: true });
  window.addEventListener('pointerup', releaseTouch, { passive: true });
  window.addEventListener('pointercancel', releaseTouch, { passive: true });
  document.documentElement.addEventListener('pointerleave', resetPointer);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', contextLost);
  resize();

  return {
    invalidate,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      gpu.reset();
      if (preparationHandle) window.cancelIdleCallback(preparationHandle);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerdown', track);
      window.removeEventListener('pointerup', releaseTouch);
      window.removeEventListener('pointercancel', releaseTouch);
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
      backlight.dispose();
      streams.dispose();
      assets.dispose();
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
      environment.dispose();
      renderer.dispose();
    },
  };
}
