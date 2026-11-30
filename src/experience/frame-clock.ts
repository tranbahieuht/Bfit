export function displayClock() {
  let interval = 0;
  let previous = 0;
  let tick = 0;
  let lastRenderTick = 0;
  let lastRenderTime = 0;
  let faster = 0;
  let fasterCount = 0;
  return {
    get interval() { return interval || 16.67; },
    get elapsedSinceRender() { return previous - lastRenderTime; },
    step(now: number) {
      const delta = previous ? now - previous : 0;
      previous = now;
      tick++;
      if (delta >= 3 && delta <= 50) {
        if (!interval) interval = delta;
        else if (delta < interval * .78) {
          if (!faster || Math.abs(delta - faster) > faster*.16) {
            faster = delta;
            fasterCount = 0;
          }
          if (++fasterCount >= 3) {
            interval = faster;
            fasterCount = 0;
          }
        } else {
          fasterCount = 0;
          if (delta < interval * 1.24) interval += .08 * (delta - interval);
        }
      }
    },
    due(divisor: number) { return tick - lastRenderTick >= divisor; },
    rendered() {
      lastRenderTick = tick;
      lastRenderTime = previous;
    },
    reset() { interval = previous = tick = lastRenderTick = lastRenderTime = faster = fasterCount = 0; },
  };
}

export function gpuClock(gl: WebGL2RenderingContext | WebGLRenderingContext) {
  if (!('beginQuery' in gl)) return { cost: 0, begin() {}, end() {}, reset() {} };
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let pending: WebGLQuery | null = null;
  let active = false;
  let frames = 0;
  let measured = 0;
  return {
    get cost() { return measured; },
    begin() {
      if (!timer || ++frames % 8 !== 0) return;
      if (pending) {
        if (!gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return;
        const ms = gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6;
        measured = gl.getParameter(timer.GPU_DISJOINT_EXT) || !Number.isFinite(ms) ? 0
          : measured ? measured + .28 * (ms - measured) : ms;
        gl.deleteQuery(pending);
        pending = null;
      }
      if (gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
      pending = gl.createQuery();
      if (pending) {
        gl.beginQuery(timer.TIME_ELAPSED_EXT, pending);
        active = true;
      }
    },
    end() {
      if (timer && active) gl.endQuery(timer.TIME_ELAPSED_EXT);
      active = false;
    },
    reset() {
      if (pending) gl.deleteQuery(pending);
      pending = null;
      frames = measured = 0;
    },
  };
}
