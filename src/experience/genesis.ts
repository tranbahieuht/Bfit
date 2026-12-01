import { openingCues, smoothCue } from './entry-motion';

const visitKey = 'bfit-genesis-v1';
const stages = ['The Awakening', 'The Formation', 'The Evolution', 'The Genesis'];

export const genesisBootstrap = `(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.dataset.genesis = 'pending';
  const release = () => {
    if (root.dataset.genesis === 'pending') root.dataset.genesis = 'static';
    document.removeEventListener('click', skip);
  };
  const skip = (event) => {
    if (root.dataset.genesis === 'pending' && event.target.closest?.('#genesis-skip')) {
      release();
      document.getElementById('main')?.focus({ preventScroll: true });
    }
  };
  document.addEventListener('click', skip);
  setTimeout(release, 7000);
})()`;

export function createGenesis(overlay: HTMLElement, finish: () => void) {
  const canvas = overlay.querySelector('canvas')!;
  const context = canvas.getContext('2d', { alpha: true });
  const number = overlay.querySelector('output')!;
  const label = overlay.querySelector<HTMLElement>('.genesis-phase')!;
  const status = overlay.querySelector<HTMLElement>('[role="progressbar"]')!;
  number.value = '0%';
  label.textContent = stages[0];
  status.setAttribute('aria-valuenow', '0');
  const root = document.documentElement;
  let returning = false;
  try { returning = localStorage.getItem(visitKey) === '1'; } catch {}
  const origin = performance.now();
  let previous = origin;
  let shown = 0;
  let target = 0;
  let lastStage = -1;
  let lastPercent = -1;
  let lastDraw = -Infinity;
  let frame = 0;
  let worldVisible = false;
  let worldBlend = 0;
  let intro = !location.hash || location.hash === '#origin';

  const paint = context ? genesisField(context) : null;

  function setStyle(property: string, value: number) {
    const formatted = value.toFixed(3);
    if (root.style.getPropertyValue(property) !== formatted) root.style.setProperty(property, formatted);
  }

  function tick(now: number) {
    const step = Math.min(64, now - previous);
    previous = now;
    shown += (target - shown) * -Math.expm1(-step / (returning || !intro ? 52 : 147));
    if (target === 1 && shown > .996) shown = 1;
    const stage = shown < .25 ? 0 : shown < .50 ? 1 : shown < .85 ? 2 : 3;
    if (stage !== lastStage) {
      lastStage = stage;
      label.textContent = stages[stage];
    }
    const percent = shown === 1 ? 100 : Math.min(99, Math.floor(shown * 100));
    if (percent !== lastPercent) {
      lastPercent = percent;
      number.value = String(percent) + '%';
      status.setAttribute('aria-valuenow', String(percent));
    }
    if (worldVisible) worldBlend += (1 - worldBlend) * -Math.expm1(-step / 63);
    const veil = 1 - worldBlend * smoothCue(shown, .51, .994);
    setStyle('--genesis-veil', veil);
    setStyle('--genesis-hud', 1 - smoothCue(shown, .92, .998));
    setStyle('--genesis-nav', smoothCue(shown, .89, 1));
    if (paint && veil > .001 && now - lastDraw >= 31) {
      if (lastDraw === -Infinity) overlay.dataset.field = 'painted';
      lastDraw = now;
      paint((now - origin) * .001, shown);
    }
    if (shown === 1) {
      try { localStorage.setItem(visitKey, '1'); } catch {}
      finish();
    } else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  return {
    progress(value: number) {
      target = Math.max(value, target);

    },
    revealWorld() { worldVisible = true; },
    cues() { return intro ? openingCues(shown) : null; },
    skipIntro() { intro = false; },
    dispose() {
      cancelAnimationFrame(frame);
      delete overlay.dataset.field;
      root.style.removeProperty('--genesis-veil');
      root.style.removeProperty('--genesis-hud');
      root.style.removeProperty('--genesis-nav');
      canvas.width = canvas.height = 1;
    },
  };
}

function genesisField(ctx: CanvasRenderingContext2D) {
  const canvas = ctx.canvas;
  const tau = Math.PI * 2;
  let seed = 719;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const stars = Array.from({ length: 167 }, () => [random(), random(), random(), random()]);
  const matter = Array.from({ length: 76 }, () => [random(), random(), random(), random()]);
  let width = 0, height = 0, x = 0, y = 0, scale = 0;
  let haze: CanvasGradient;
  let halo: CanvasGradient;

  return (time: number, progress: number) => {
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    const ratio = Math.min(.83, Math.sqrt(840000 / Math.max(1, cssWidth * cssHeight)));
    const w = Math.max(1, Math.round(cssWidth * ratio));
    const h = Math.max(1, Math.round(cssHeight * ratio));
    if (w !== width || h !== height) {
      width = canvas.width = w;
      height = canvas.height = h;
      const landscape = cssWidth >= 900 && w / h >= 1.25;
      x = w * (landscape ? .665 : .514);
      y = h * (landscape ? .484 : .405);
      scale = Math.min(w, h);
      haze = ctx.createRadialGradient(x, y, 0, x, y, scale * .72);
      haze.addColorStop(0, '#1b235f');
      haze.addColorStop(.28, '#221844');
      haze.addColorStop(.62, '#100f2b');
      haze.addColorStop(1, '#08091700');
      halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      halo.addColorStop(0, '#f7f4ff');
      halo.addColorStop(.055, '#d1e8ff');
      halo.addColorStop(.13, '#6686f4af');
      halo.addColorStop(.32, '#6448e259');
      halo.addColorStop(1, '#4b47fc00');
    }
    const forming = smoothCue(progress, .15, .41);
    const weaving = smoothCue(progress, .42, .78);
    const settling = smoothCue(progress, .78, 1);
    const pulse = .89 + .11 * Math.sin(time * 2.1);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = .67 + .33 * forming;
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    for (const [u, v, brightness, drift] of stars) {
      ctx.globalAlpha = (.10 + brightness * .63) * (.73 + .27 * Math.sin(time * (.22 + drift) + u * 31));
      ctx.fillStyle = brightness > .8 ? '#eee2ff' : '#8e9fd4';
      const shift = time * (.19 + drift * .25);
      const size = .35 + .91 * brightness ** 3;
      ctx.fillRect((u * w + shift) % w, v * h, size, size);
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (const [u, v, glow, distance] of matter) {
      const radius = scale * (.055 + .75 * ((1 + distance - time * (.013 + glow * .024) % 1) % 1));
      const angle = u * tau + .19 * time + 1.6 * (1 - radius / scale);
      const stretch = .63 + .38 * v;
      ctx.globalAlpha = glow * (.38 - .13 * forming) * Math.min(1, radius / (scale * .13));
      ctx.strokeStyle = glow > .73 ? '#c4b9ff' : '#6a8bd6';
      ctx.lineWidth = .45 + .46 * v;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius * stretch);
      ctx.lineTo(Math.cos(angle - .014) * (radius + 4 + glow * 12), Math.sin(angle - .014) * (radius + 4 + glow * 12) * stretch);
      ctx.stroke();
    }

    // Narrow orbiting ribbons pull the helix into the area occupied by the real hero sculpture.
    for (let i = 0; i < 12; i++) {
      const front = i % 3 === 0;
      const angle = i * .53 + time * (.07 + .008 * (i % 3));
      const radius = scale * (.083 + i * .021 + .13 * weaving);
      const sweep = .87 + .48 * Math.sin(i * 1.44) + .67 * weaving;
      ctx.strokeStyle = ['#6785db', '#9a6fda', '#779ddf', '#d1e7ff'][i % 4];
      ctx.lineWidth = front ? 1.05 : .53;
      ctx.globalAlpha = (.21 + .55 * forming) * (front ? .75 : .43) * (1 - settling * .47);
      ctx.beginPath();
      for (let j = 0; j <= 42; j++) {
        const a = angle + sweep * j / 42;
        const r = radius * (1 + .22 * Math.sin(2 * a + time * .17 + i));
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a * 1.23 + i) * r * (.60 - .21 * weaving);
        if (j) ctx.lineTo(dx, dy);
        else ctx.moveTo(dx, dy);
      }
      ctx.stroke();
    }

    function helix(u: number, side: number) {
      const phase = tau * (u * (1.63 + .48 * weaving) - time * .113) + side * Math.PI;
      const coil = Math.sin(phase) * (.065 - .019 * weaving) * Math.sin(u * Math.PI) ** .58;
      const axis = (u - .5) * (.37 + .20 * weaving);
      return [scale * (axis * .77 + coil), scale * (-axis * .69 + .76 * coil + .034 * Math.sin(u * 7.4 + time * .5))];
    }
    ctx.globalAlpha = .63 * forming * (1 - .86 * weaving);
    for (let i = 0; i <= 28; i++) {
      const u = (i + .5) / 29;
      const [ax, ay] = helix(u, 0);
      const [bx, by] = helix(u, 1);
      ctx.strokeStyle = i % 3 === 0 ? '#7cc7ff' : '#6e76ba';
      ctx.lineWidth = .55;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) * .5 + 3, (ay + by) * .5 + 5, bx, by);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = '#c7d9ff';
        const glow = .7 + 1.6 * Math.max(0, Math.sin(time * 2.8 - u * 12)) ** 5;
        ctx.fillRect(ax, ay, glow, glow);
      }
    }
    for (let side = 0; side < 2; side++) {
      ctx.strokeStyle = side ? '#ca9ffb' : '#9dc5fa';
      ctx.lineWidth = .8 + 1.45 * weaving;
      ctx.globalAlpha = forming * (.78 - .54 * settling);
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const [px, py] = helix(i / 64, side);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    // Signals branch out from the filaments while their endpoints stay attached to the moving coil.
    for (let i = 0; i < 18; i++) {
      const u = .10 + .80 * i / 17;
      const [ax, ay] = helix(u, i % 2);
      const out = (i % 2 ? 1 : -1) * scale * (.033 + .078 * stars[i][2]);
      const ex = ax + out * (.58 + .37 * weaving);
      const ey = ay + out * .75;
      ctx.globalAlpha = forming * (1 - .68 * settling) * (.22 + .29 * Math.sin(time * .81 + i) ** 2);
      ctx.strokeStyle = i % 2 ? '#aeb4ff' : '#86b9f4';
      ctx.lineWidth = .55;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.bezierCurveTo(ax + out * .09, ay + out * .38, ex - out * .41, ey, ex, ey);
      ctx.stroke();
      ctx.fillStyle = '#d2c9ff';
      ctx.fillRect(ex, ey, 1.35, 1.35);
    }

    ctx.globalAlpha = pulse * (1 - .66 * forming) * (1 - .65 * settling);
    ctx.scale(scale * (.103 + .058 * forming), scale * (.103 + .058 * forming));
    ctx.fillStyle = halo;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.globalAlpha = 1;
  };
}
