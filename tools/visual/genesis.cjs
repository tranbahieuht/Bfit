const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.BFIT_PLAYWRIGHT_PATH || 'playwright');

const [baseline, genesis, destination = 'review/genesis'] = process.argv.slice(2);
const record = process.argv.includes('--record');
const matrix = process.argv.includes('--matrix');
const mobileCpu = process.argv.includes('--mobile-cpu');
const compare = !record && !matrix;
if (!baseline || !genesis) throw new Error('Pass the baseline URL, Genesis URL and output directory.');
fs.mkdirSync(destination, { recursive: true });

const profiles = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];
const landmarks = [['origin', 0], ['body', .10], ['mind', .28], ['time', .44], ['bana', .60],
  ['experience', .74], ['return', .88], ['membership', .94]];
const round = (value) => Number(value.toFixed(2));

function instrument() {
  const results = window.genesisProfile = { frames: [], phases: [], long: [], commands: [],
    heapPeak: 0, texturePeak: 0, buffersPeak: 0, lcp: null };
  for (const [type, report] of [
    ['longtask', ({ startTime, duration }) => results.long.push({ at: startTime, duration })],
    ['largest-contentful-paint', ({ startTime }) => { results.lcp = startTime; }],
  ]) {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(report)).observe({ type, buffered: true });
    } catch {}
  }
  let phase = '';
  const observer = new MutationObserver(() => {
    const next = document.documentElement?.dataset.genesis || document.querySelector('.journey-ui')?.dataset.engine;
    if (next && next !== phase) {
      results.phases.push({ mode: next, at: performance.now() });
      phase = next;
    }
  });
  observer.observe(document, { attributes: true, childList: true, subtree: true });
  setInterval(() => {
    results.heapPeak = Math.max(results.heapPeak, performance.memory?.usedJSHeapSize || 0);
  }, 125);

  const textures = new Map();
  const buffers = new Map();
  let textureBytes = 0;
  let bufferBytes = 0;
  const formats = new Map([[0x8229, 1], [0x822b, 2], [0x8051, 3], [0x8058, 4], [0x8c43, 4],
    [0x881a, 8], [0x8814, 16], [0x822d, 2], [0x822f, 4], [0x8c3a, 4], [0x8c3d, 4]]);
  const targets = new Map([[0x8892, 0x8894], [0x8893, 0x8895], [0x88eb, 0x88ed], [0x88ec, 0x88ef]]);
  const proto = WebGL2RenderingContext.prototype;
  function observe(name, callback, measure = false) {
    const original = proto[name];
    proto[name] = function (...args) {
      const start = measure ? performance.now() : 0;
      const result = original.apply(this, args);
      callback(this, args, start, measure ? performance.now() - start : 0);
      return result;
    };
  }
  const command = (kind, at, duration) => results.commands.push({ kind, at, duration });
  observe('compileShader', (_, _args, at, duration) => command('compileShader', at, duration), true);
  observe('linkProgram', (_, _args, at, duration) => command('linkProgram', at, duration), true);
  observe('texStorage2D', (gl, [target, levels, format, width, height], at, duration) => {
    command('texture', at, duration);
    if (target !== gl.TEXTURE_2D || !formats.has(format)) return;
    const texture = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (!texture) return;
    let bytes = 0;
    for (let level = 0; level < levels; level++) {
      bytes += Math.max(1, width >> level) * Math.max(1, height >> level) * formats.get(format);
    }
    textureBytes += bytes - (textures.get(texture) ?? 0);
    textures.set(texture, bytes);
    results.texturePeak = Math.max(textureBytes, results.texturePeak);
  }, true);
  observe('deleteTexture', (_, [texture]) => {
    textureBytes -= textures.get(texture) ?? 0;
    textures.delete(texture);
  });
  observe('bufferData', (gl, [target, data], at, duration) => {
    command('buffer', at, duration);
    if (!targets.has(target)) return;
    const buffer = gl.getParameter(targets.get(target));
    if (!buffer) return;
    const bytes = typeof data === 'number' ? data : data?.byteLength ?? 0;
    bufferBytes += bytes - (buffers.get(buffer) ?? 0);
    buffers.set(buffer, bytes);
    results.buffersPeak = Math.max(results.buffersPeak, bufferBytes);
  }, true);
  observe('deleteBuffer', (_, [buffer]) => {
    bufferBytes -= buffers.get(buffer) ?? 0;
    buffers.delete(buffer);
  });

  let current;
  observe('clear', () => { if (current) current.rendered = true; });
  const next = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => next((t) => {
    current = { t, rendered: false };
    const start = performance.now();
    try {
      callback(t);
    } finally {
      if (current.rendered) results.frames.push({ t, cpu: performance.now() - start });
      current = null;
    }
  });
}

async function trajectory(page, duration, reverse = false) {
  return page.evaluate(async ({ landmarks, duration, reverse }) => {
    const maxY = document.documentElement.scrollHeight - innerHeight;
    const points = landmarks.map(([id, p]) =>
      [document.getElementById(id).getBoundingClientRect().top + scrollY, p]);
    points.push([maxY, 1]);
    const max = points.length - 2;
    const started = performance.now();
    const ticks = [];
    await new Promise((resolve) => requestAnimationFrame(function scroll(now) {
      ticks.push(now);
      const t = Math.min(1, (now - started) / duration);
      const progress = reverse ? 1 - t : t;
      let i = 0;
      while (i < max && points[i + 1][1] < progress) i++;
      const [left, from] = points[i];
      const [right, to] = points[i + 1];
      window.scrollTo({ top: left + (right - left) * (progress - from) / (to - from), behavior: 'instant' });
      if (t < 1) requestAnimationFrame(scroll);
      else resolve();
    }));
    return { started, ended: performance.now(), ticks };
  }, { landmarks, duration, reverse });
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return Object.fromEntries(Object.entries({ median: .5, p95: .95, p99: .99, max: 1 })
    .map(([key, ratio]) => [key, sorted.length ? round(sorted[Math.ceil(sorted.length * ratio) - 1]) : null]));
}

function summarizeCommands(commands) {
  return Object.fromEntries(['compileShader', 'linkProgram', 'texture', 'buffer'].map((kind) => {
    const entries = commands.filter((entry) => entry.kind === kind);
    return [kind, { count: entries.length, apiCpuMs: round(entries.reduce((sum, entry) => sum + entry.duration, 0)) }];
  }));
}

function summarize({ started, ended, ticks }, data) {
  const frames = data.frames.filter(({ t }) => t >= started && t <= ended);
  const gaps = frames.slice(1).map(({ t }, i) => t - frames[i].t);
  const callbacks = ticks.slice(1).map((t, i) => t - ticks[i]);
  const commands = data.commands.filter(({ at }) => at >= started && at <= ended);
  return {
    frames: frames.length,
    frameMs: stats(gaps),
    animationCallbackMs: stats(callbacks),
    framesOver50ms: gaps.filter((ms) => ms > 50).length,
    framesOver33ms: gaps.filter((ms) => ms > 33.4).length,
    firstRenderDelayMs: frames.length ? round(frames[0].t - started) : null,
    longTasks: data.long.filter(({ at }) => at >= started && at <= ended),
    frameCpuMs: stats(frames.map(({ cpu }) => cpu)),
    commands: summarizeCommands(commands),
  };
}

function viewport(profile) {
  return { viewport: { width: profile.width, height: profile.height },
    isMobile: profile.mobile, hasTouch: profile.mobile };
}

async function enter(page, url, mode = 'live', reload = false) {
  if (reload) await page.reload({ waitUntil: 'domcontentloaded' });
  else await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((mode) => {
    const engine = document.querySelector('.journey-ui')?.dataset.engine;
    const phase = document.documentElement.dataset.genesis;
    return engine === mode && (!phase || phase === mode);
  }, mode, { timeout: 35000 });
}

async function collect(page) {
  return page.evaluate(() => {
    const resource = (entry) => ({
      name: new URL(entry.name).pathname, at: entry.startTime, end: entry.responseEnd,
      transfer: entry.transferSize, encoded: entry.encodedBodySize,
    });
    const gl = document.querySelector('.visual-world canvas').getContext('webgl2');
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      ...window.genesisProfile, graphics: gl?.getParameter(extension?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      assets: { ...document.querySelector('.visual-world canvas').dataset },
      paint: performance.getEntriesByType('paint').map((e) => [e.name, e.startTime]),
      measures: performance.getEntriesByType('measure').filter((e) => e.name.startsWith('bfit:'))
        .map(({ name, startTime, duration }) => ({ name, at: startTime, duration })),
      marks: performance.getEntriesByType('mark').filter((e) => e.name.startsWith('bfit:'))
        .map(({ name, startTime, detail }) => ({ name, at: startTime, detail })),
      resources: [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map(resource),
    };
  });
}

async function measuredVisit(page, url, reload) {
  await enter(page, url, 'live', reload);
  const forward = await trajectory(page, 10500);
  const reverse = await trajectory(page, 7550, true);
  const data = await collect(page);
  const ready = data.marks.find(({ name }) => name === 'bfit:ready')?.at ?? data.phases.find(({ mode }) => mode === 'live')?.at;
  const entry = data.marks.find(({ name }) => name === 'bfit:entry-live')?.at ?? ready;
  const transfer = (entries) => entries.reduce((sum, item) => sum + item.transfer, 0);
  return {
    firstPaintMs: data.paint, lcpMs: data.lcp, readyMs: round(ready), scrollReleaseMs: round(entry),
    bytesBeforeEntry: transfer(data.resources.filter((e) => e.end <= entry)),
    bytesThroughJourney: transfer(data.resources),
    renderDevice: data.graphics, assets: data.assets,
    peakObservedBytes: { heap: data.heapPeak, textures2D: data.texturePeak, buffers: data.buffersPeak },
    loadLongTasks: data.long.filter(({ at }) => at <= entry),
    startupCommands: summarizeCommands(data.commands.filter(({ at }) => at <= entry)),
    staged: data.measures, resources: data.resources,
    forward: summarize(forward, data), reverse: summarize(reverse, data),
  };
}

async function benchmark(browser) {
  const output = { version: browser.version(), cpuSlowdown: mobileCpu ? 4 : 1, runs: {} };
  for (const profile of mobileCpu ? [profiles[1]] : profiles) {
    const runs = output.runs[profile.name] = {};
    for (const [label, url] of [['baseline', baseline], ['genesis', genesis]]) {
      const context = await browser.newContext(viewport(profile));
      try {
        await context.addInitScript(instrument);
        const page = await context.newPage();
        if (mobileCpu) {
          const session = await context.newCDPSession(page);
          await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        }
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        const cold = await measuredVisit(page, url, false);
        const warm = mobileCpu ? undefined : await measuredVisit(page, url, true);
        assert.deepEqual(errors, []);
        runs[label] = { cold, warm };
        console.log(profile.name, label, { ready: cold.readyMs, forward: cold.forward.frameMs, reverse: cold.reverse.frameMs });
      } finally {
        await context.close();
      }
    }
  }
  const file = mobileCpu ? 'metrics-mobile-cpu.json' : 'metrics.json';
  fs.writeFileSync(path.join(destination, file), JSON.stringify(output, null, 2));
}

async function capture(browser) {
  for (const profile of profiles) {
    const context = await browser.newContext({ ...viewport(profile),
      recordVideo: { dir: destination, size: { width: profile.width, height: profile.height } } });
    try {
      const page = await context.newPage();
      await enter(page, genesis);
      await page.screenshot({ path: path.join(destination, profile.name + '-hero.png') });
      await trajectory(page, 13200);
      await trajectory(page, 8700, true);
      const video = page.video();
      await page.close();
      await video.saveAs(path.join(destination, profile.name + '-genesis.webm'));
      fs.unlinkSync(await video.path());
    } finally {
      await context.close();
    }
  }
}

async function scenarios(browser) {
  const results = [];
  async function scenario(name, options, work) {
    const context = await browser.newContext({ ...viewport(profiles[0]), ...options });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      const detail = await work(context, page);
      assert.deepEqual(errors, []);
      results.push({ name, ...detail });
      console.log(name, detail);
    } finally {
      await context.close();
    }
  }
  const dataset = (page) => page.locator('.visual-world canvas').evaluate((e) => ({ ...e.dataset }));
  await scenario('Slow mobile network and scroll lock', viewport(profiles[1]), async (context, page) => {
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', { offline: false, latency: 140,
      downloadThroughput: 225000, uploadThroughput: 90000 });
    await page.goto(genesis, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.genesis');
    const start = await page.evaluate(() => scrollY);
    await page.keyboard.press('End');
    await page.mouse.wheel(0, 750);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 170, y: 650 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 170, y: 210 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.evaluate(() => scrollY), start);
    await page.waitForFunction(() => document.documentElement.dataset.genesis === 'live', {}, { timeout: 35000 });
    await page.keyboard.press('PageDown');
    await page.waitForFunction((p) => scrollY > p, start);
    return { readyMs: await page.evaluate(() => performance.getEntriesByName('bfit:ready')[0].startTime), ...await dataset(page) };
  });
  await scenario('Low tier', {}, async (context, page) => {
    await context.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }));
    await enter(page, genesis);
    const state = await dataset(page);
    assert.equal(state.deliveryTier, 'low');
    assert.equal(state.openingMesh, 'compact');
    await trajectory(page, 3400);
    await trajectory(page, 2700, true);
    return state;
  });
  await scenario('Reduced motion, direct chapter and contact', { reducedMotion: 'reduce' }, async (_, page) => {
    await enter(page, genesis + '#bana', 'static');
    await page.waitForSelector('.journey-ui[data-chapter=bana]', { state: 'attached' });
    assert.equal(await page.locator('.genesis').isVisible(), false);
    await page.locator('.desktop-contact a').click();
    await page.waitForURL('**/lien-he/');
    return { contact: new URL(page.url()).pathname };
  });
  await scenario('Live deep link and scroll restoration', {}, async (_, page) => {
    await enter(page, genesis + '#time');
    await page.waitForSelector('.journey-ui[data-chapter=time]', { state: 'attached' });
    const initial = await page.evaluate(() => scrollY);
    assert.ok(initial > 100);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.dataset.genesis === 'live', {}, { timeout: 35000 });
    assert.equal(await page.evaluate(() => scrollY), initial);
    return { restoredScrollY: initial };
  });
  await scenario('Asset failure, procedural scene and missing plate', {}, async (_, page) => {
    await page.route(/logo-studio\.glb|\/cgi\/universe\/(body|mind|time|bana)\.glb|\/cgi\/opening\/00\.webp/, (route) =>
      route.fulfill({ status: 404, body: 'QA missing asset' }));
    await enter(page, genesis);
    const state = await dataset(page);
    assert.equal(state.openingMesh, 'fallback');
    assert.equal(state.dnaMesh, 'fallback');
    assert.match(state.assetFallbacks, /bana,body,logo-studio,mind,plate-0,time/);
    await trajectory(page, 4500);
    await trajectory(page, 3500, true);
    return state;
  });
  await scenario('Transient model failure retries and recovers', {}, async (_, page) => {
    let requests = 0;
    await page.route(/logo-(studio|compact)\.glb/, (route) => {
      if (++requests === 1) return route.fulfill({ status: 503, body: 'QA transient failure' });
      return route.continue();
    });
    await enter(page, genesis);
    const state = await dataset(page);
    assert.equal(requests, 2);
    assert.equal(state.assetFallbacks, '');
    assert.notEqual(state.openingMesh, 'fallback');
    return { requests, mesh: state.openingMesh };
  });
  await scenario('WebGL unavailable', {}, async (context, page) => {
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : original.call(this, kind, ...args);
      };
    });
    await enter(page, genesis, 'static');
    assert.equal(await page.evaluate(() => performance.getEntriesByName('bfit:ready').length), 0);
    await page.locator('.desktop-contact a').click();
    await page.waitForURL('**/lien-he/');
    return { contact: new URL(page.url()).pathname };
  });
  await scenario('Keyboard skips during a stalled asset', {}, async (_, page) => {
    await page.route('**/cgi/opening/logo-studio.glb', () => {});
    await page.goto(genesis, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#genesis-skip').textContent(), 'Mở phiên bản tĩnh');
    await page.locator('#genesis-skip').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.documentElement.dataset.genesis === 'static');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main');
    assert.equal(await page.locator('main').evaluate((e) => e.inert), false);
    assert.equal(await page.evaluate(() => performance.getEntriesByName('bfit:ready').length), 0);
    return { active: await page.evaluate(() => document.activeElement.id) };
  });
  await scenario('Static site without JavaScript', { javaScriptEnabled: false }, async (_, page) => {
    await page.goto(genesis, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('.genesis').isVisible(), false);
    await page.locator('.desktop-contact a').click();
    await page.waitForURL('**/lien-he/');
    return { contact: new URL(page.url()).pathname };
  });
  fs.writeFileSync(path.join(destination, 'scenarios.json'), JSON.stringify(results, null, 2));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome',
    args: ['--enable-webgl', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  try {
    if (compare) await benchmark(browser);
    if (record) await capture(browser);
    if (matrix) await scenarios(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
