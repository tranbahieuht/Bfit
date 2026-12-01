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

export function openingCues(progress: number) {
  const studio = smoothCue(progress, .71, .99);
  const tagline = smoothCue(progress, .88, .99);
  const cta = smoothCue(progress, .92, 1);
  return {
    studio: .57 + .43 * studio,
    metal: smoothCue(progress, .60, .99),
    neural: smoothCue(progress, .78, 1),
    title: smoothCue(progress, .83, .96),
    tagline, taglineRise: tagline,
    cta, ctaRise: cta,
  };
}

export function smoothCue(value: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

export type OpeningCues = ReturnType<typeof openingCues>;
