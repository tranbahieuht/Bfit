const sessionKey = 'bfit-cinematic-opening';

// Run before the first paint. The timeout leaves the plain HTML available if hydration or WebGL stalls.
export const openingBootstrap = `try {
  if (!sessionStorage.getItem('${sessionKey}') && (!location.hash || location.hash === '#origin')
      && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.opening = 'pending';
    setTimeout(() => {
      if (document.documentElement.dataset.opening === 'pending') delete document.documentElement.dataset.opening;
    }, 2000);
  }
} catch {}`;

export function rememberOpening() {
  try { sessionStorage.setItem(sessionKey, '1'); } catch { /* Storage can be disabled. */ }
}

export type Spring = { value: number; velocity: number };

export function advanceSpring(spring: Spring, target: number, dt: number, frequency: number, damping = 1) {
  // Closed-form spring integration stays stable across frame rates and browser throttling.
  const offset = spring.value - target;
  const decay = Math.exp(-frequency * damping * dt);
  if (damping === 1) {
    const slope = spring.velocity + frequency * offset;
    spring.value = target + (offset + slope * dt) * decay;
    spring.velocity = (spring.velocity - frequency * slope * dt) * decay;
  } else {
    const rate = frequency * Math.sqrt(1 - damping * damping);
    const slope = (spring.velocity + frequency * damping * offset) / rate;
    const phase = rate * dt;
    const cos = Math.cos(phase), sin = Math.sin(phase);
    const next = offset * cos + slope * sin;
    spring.value = target + next * decay;
    spring.velocity = (rate * (slope * cos - offset * sin) - frequency * damping * next) * decay;
  }
}

export const openingDuration = 1.87;

function cue(seconds: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (seconds - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function rise(seconds: number, start: number) {
  const t = Math.max(0, seconds - start);
  return 1 - Math.exp(-t * 7.7) * (Math.cos(t * 10.8) + .71 * Math.sin(t * 10.8));
}

export function openingCues(seconds: number) {
  return {
    studio: .57 + .43 * cue(seconds, 0, 1.02),
    metal: cue(seconds, .10, 1.11),
    neural: cue(seconds, .54, 1.41),
    title: cue(seconds, .54, 1.27),
    tagline: cue(seconds, .87, 1.46),
    cta: cue(seconds, 1.05, 1.68),
    taglineRise: rise(seconds, .81),
    ctaRise: rise(seconds, .99),
  };
}

export type OpeningCues = ReturnType<typeof openingCues>;
