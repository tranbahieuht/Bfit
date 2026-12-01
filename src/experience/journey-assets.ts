import portraitSky from '../../public/cgi/canvas/nebula-portrait.webp';
import wideSky from '../../public/cgi/canvas/nebula.webp';
import { basePath } from '../components/content';
import plates from './opening-plates.json';
import { checkPreparation, measure, type Readiness } from './readiness';

export type OpeningQuality = 'studio' | 'compact';
export type ModelName = 'logo-studio' | 'logo-compact' | 'body' | 'mind' | 'time' | 'bana';
export type SubjectName = 'mind' | 'time' | 'bana';
export type Tracks = [number, number, number][][];

const opening = basePath + '/cgi/opening/';
const universe = basePath + '/cgi/universe/';

const warmShots = [
  .000, // Hero and logo finish.
  .048, // Macro immersion.
  .154, // DNA.
  .238, // DNA to neural bridge.
  .320, // Neural universe.
  .451, // Infinity.
  .635, // BANA.
  .835, // Living loop.
  .929, // Closing logo.
];

export function journeyManifest(quality: OpeningQuality, compactGraphics: boolean, portrait: boolean) {
  return {
    logo: ('logo-' + quality) as ModelName,
    subjects: ['mind', 'time', 'bana'] as const,
    plates: plates.map((_, i) => i).filter((i) => !compactGraphics || i === 0 || i % 2 === 1),
    sky: portrait ? 'portrait' as const : 'wide' as const,
    warmShots,
  };
}

function pool(limit: number, signal: AbortSignal) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      checkPreparation(signal);
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

async function withTimeout<T>(signal: AbortSignal, ms: number, work: (attempt: AbortSignal) => Promise<T>) {
  checkPreparation(signal);
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  const timeout = window.setTimeout(() => controller.abort(), ms);
  signal.addEventListener('abort', abort, { once: true });
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

async function download(url: string, signal: AbortSignal) {
  for (const timeout of [9000, 6500]) {
    try {
      const data = await withTimeout(signal, timeout, async (attempt) => {
        const response = await fetch(url, { signal: attempt });
        if (response.ok) return response.arrayBuffer();
        if (response.status >= 500 || response.status === 429) throw new Error('BFit request is retryable');
        return undefined;
      });
      if (data) return data;
      break;
    } catch (error) {
      checkPreparation(signal);
      if (timeout === 6500) throw error;
    }
  }
  throw new Error('BFit asset unavailable: ' + url);
}

function requestImage(url: string, signal: AbortSignal) {
  return withTimeout(signal, 9000, (attempt) => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const abort = () => {
      image.removeAttribute('src');
      reject(attempt.reason);
    };
    attempt.addEventListener('abort', abort, { once: true });
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('BFit image unavailable: ' + url));
    image.src = url;
  }));
}

export async function loadImage(url: string, signal: AbortSignal) {
  const image = await requestImage(url, signal);
  await image.decode();
  return image;
}

export function skyURL(kind: 'portrait' | 'wide') {
  return (kind === 'portrait' ? portraitSky : wideSky).src;
}

export function journeyAssets(readiness: Readiness, signal: AbortSignal, low: boolean) {
  const network = pool(low ? 2 : 3, signal);
  const decode = pool(1, signal);
  const failures = new Set<string>();
  const modules = importModelModules();
  void modules.catch(() => {});

  async function run<T, U>(name: string, fetchAsset: () => Promise<T>, decodeAsset: (asset: T) => Promise<U>, after?: Promise<unknown>) {
    try {
      const raw = await network(() => measure(name + ':network', fetchAsset))
        .finally(() => readiness.step('network'));
      await after;
      return await decode(() => measure(name + ':decode', () => decodeAsset(raw)));
    } catch {
      failures.add(name);
      return undefined;
    } finally {
      readiness.step('decode');
    }
  }

  async function image(name: string, url: string) {
    // HTML image requests share the HTTP cache with the CSS sky and decode before construction.
    return run(name, () => requestImage(url, signal), async (image) => {
      await image.decode();
      return image;
    });
  }

  return {
    failures, modules,
    model<T>(name: ModelName, prepare: (bytes: ArrayBuffer) => Promise<T>, after?: Promise<unknown>) {
      const directory = name.startsWith('logo-') ? opening : universe;
      return run(name, () => download(directory + name + '.glb', signal), prepare, after);
    },
    tracks(name: SubjectName) {
      return run(name + '-tracks', () => download(universe + name + '-tracks.json', signal),
        async (data) => JSON.parse(new TextDecoder().decode(data)) as Tracks);
    },
    plate(index: number) {
      return image('plate-' + index, opening + plates[index].file + '.webp');
    },
    sky(kind: 'portrait' | 'wide') {
      return image('sky-' + kind, skyURL(kind));
    },
  };
}

export async function importModelModules() {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  await MeshoptDecoder.ready;
  return { GLTFLoader, MeshoptDecoder };
}

export async function prepareFonts() {
  await Promise.allSettled([
    document.fonts.load('700 1rem "Manrope Variable"', 'BFIT The Evolution of Living'),
    document.fonts.load('400 1rem "Be Vietnam Pro"', 'Chăm sóc sức khỏe và lối sống'),
    document.fonts.load('500 1rem "Be Vietnam Pro"', 'Liên hệ Trải nghiệm'),
    document.fonts.load('400 1rem "IBM Plex Mono"', 'GENESIS 0123456789%'),
  ]);
}
