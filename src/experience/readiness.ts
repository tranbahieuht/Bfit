const weights = { network: .27, decode: .23, scene: .22, shaders: .13, gpu: .14, verify: .01 } as const;
type Stage = keyof typeof weights;
type Counts = Record<Stage, number>;

export function createReadiness(report: (value: number) => void) {
  const completed: Counts = { network: 0, decode: 0, scene: 0, shaders: 0, gpu: 0, verify: 0 };
  const stages = Object.keys(weights) as Stage[];
  let total: Counts | undefined;
  let value = 0;

  return {
    plan(counts: Counts) {
      total = counts;
    },
    setTotal(stage: Stage, count: number) {
      if (total) total[stage] = count;
    },
    step(stage: Stage) {
      completed[stage]++;
      if (!total) return;
      const next = stages.reduce((sum, key) => sum + weights[key] * Math.min(1, completed[key] / total![key]), 0);
      value = Math.max(value, completed.verify ? 1 : Math.min(.99, next));
      report(value);
    },
  };
}

export type Readiness = ReturnType<typeof createReadiness>;

export async function measure<T>(name: string, work: () => T | Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await work();
  } finally {
    performance.measure('bfit:' + name, { start, end: performance.now() });
  }
}

export function checkPreparation(signal: AbortSignal) {
  signal.throwIfAborted();
}
