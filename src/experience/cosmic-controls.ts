// World units, seconds, and normalized scroll progress. Keep primary assets stable across quality changes.
export const cosmicControls = {
  nebulaIntensity: 1.12,
  backgroundBrightness: .82,
  dustPerBank: 58,
  dustSpeed: .091,
  lightingIntensity: 1,
  exposure: 1,
  saturation: .93,
  iridescence: 1,
  emission: 1,
  reflection: 1,
  roughness: 1,
  refraction: 1,
  motionIntensity: 1,
  geometryDetail: 1,
  chapterTransitionWidth: 1,
  cameraDamping: .054,
  scrollSpeedLimit: 2.75, // Normalized progress per second, including rapid jumps.
  qualityWindow: 52,
  downgradeCooldownMs: 2800,
  recoveryCooldownMs: 7200,
  slowFrameShare: .27,
  steadyFrameShare: .055,
  cpuBudgetMs: 7.5,
} as const;

// Reduce atmospheric layers, particle counts and idle work before changing canvas resolution.
export const cosmicQuality = [
  { name: 'low', dust: .41, secondary: .56, idleInterval: 50 },
  { name: 'balanced', dust: .71, secondary: .79, idleInterval: 33.33 },
  { name: 'high', dust: 1, secondary: 1, idleInterval: 33.33 },
] as const;

export type CosmicQuality = typeof cosmicQuality[number];
export type QualityLevel = 0 | 1 | 2;

export function qualityGovernor(maximum: QualityLevel, software: boolean) {
  let level = maximum;
  let scale = 1;
  let lastChange = 0;
  let samples = 0;
  let late = 0;
  let steadyWindows = 0;
  let refresh = 16.7;
  const minScale = software ? .78 : .70;

  return {
    get mode() { return cosmicQuality[level]; },
    get scale() { return scale; },
    reset() { samples = late = steadyWindows = 0; },
    sample(now: number, rafMs: number, cpuMs: number) {
      if (rafMs < 3 || rafMs > 280) return false;
      if (rafMs < refresh) refresh += .15 * (rafMs - refresh);
      const frameBudget = Math.max(15.2, refresh * 1.48);
      if (rafMs > frameBudget || cpuMs > cosmicControls.cpuBudgetMs) late++;
      if (++samples < cosmicControls.qualityWindow) return false;
      const share = late / samples;
      samples = late = 0;
      steadyWindows = share < cosmicControls.steadyFrameShare ? steadyWindows + 1 : 0;
      const elapsed = now - lastChange;
      if (share >= cosmicControls.slowFrameShare && elapsed >= cosmicControls.downgradeCooldownMs) {
        if (level > 0) level--;
        else if (scale > minScale) scale = Math.max(minScale, scale * .88);
        else return false;
      } else if (steadyWindows >= 4 && elapsed >= cosmicControls.recoveryCooldownMs) {
        if (scale < 1) scale = Math.min(1, scale + .14);
        else if (level < maximum) level++;
        else return false;
      } else return false;
      lastChange = now;
      steadyWindows = 0;
      return true;
    },
  };
}
