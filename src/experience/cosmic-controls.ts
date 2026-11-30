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
  cameraDamping: .044,
  scrollSpeedLimit: 2.75, // Normalized progress per second, including rapid jumps.
  qualityWindow: 52,
  downgradeCooldownMs: 2800,
  recoveryCooldownMs: 7200,
  slowFrameShare: .27,
  steadyFrameShare: .055,
} as const;

// Reduce secondary layers and density before changing resolution or cadence.
export const cosmicQuality = [
  { name: 'low', dust: .41, secondary: .56 },
  { name: 'balanced', dust: .71, secondary: .79 },
  { name: 'high', dust: 1, secondary: 1 },
] as const;

export type CosmicQuality = typeof cosmicQuality[number];
export type QualityLevel = 0 | 1 | 2;

export function qualityGovernor(maximum: QualityLevel, software: boolean) {
  let level = maximum;
  let scale = 1;
  let lastChange = 0;
  let samples = 0;
  let late = 0;
  let missed = 0;
  let steadyWindows = 0;
  let divisor = 1;
  const minScale = software ? .78 : .70;

  return {
    get mode() { return cosmicQuality[level]; },
    get scale() { return scale; },
    get divisor() { return divisor; },
    reset() { samples = late = missed = steadyWindows = 0; },
    sample(now: number, refresh: number, gap: number, cpuMs: number, gpuMs: number) {
      if (gap < 3 || gap > 280) return false;
      const budget = refresh * divisor;
      const missedFrame = gap > budget + refresh*.68;
      if (missedFrame) missed++;
      // GPU timers may include asynchronous queue delays. Require timing pressure to affect delivery.
      const overloaded = missedFrame || cpuMs > budget*.82 || (gpuMs > budget && gap > budget + refresh*.30);
      if (overloaded) late++;
      if (++samples < cosmicControls.qualityWindow) return false;
      const share = late / samples;
      const missedShare = missed / samples;
      samples = late = missed = 0;
      steadyWindows = share < cosmicControls.steadyFrameShare ? steadyWindows + 1 : 0;
      const elapsed = now - lastChange;
      if (share >= cosmicControls.slowFrameShare && elapsed >= cosmicControls.downgradeCooldownMs) {
        if (level > 0) level--;
        else if (scale > minScale) scale = Math.max(minScale, scale * .88);
        else if (divisor < 3 && missedShare > .40) divisor++;
        else return false;
      } else if (steadyWindows >= 4 && elapsed >= cosmicControls.recoveryCooldownMs) {
        if (divisor > 1) {
          if (cpuMs > refresh*.6 || gpuMs > refresh*.76) return false;
          divisor--;
        } else if (scale < 1) scale = Math.min(1, scale + .14);
        else if (level < maximum) level++;
        else return false;
      } else return false;
      lastChange = now;
      steadyWindows = 0;
      return true;
    },
  };
}
