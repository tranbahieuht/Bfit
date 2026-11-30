'use client';

import { useEffect, useRef, useState } from 'react';
import { advanceSpring, rememberOpening, type OpeningCues } from '../experience/entry-motion';
import { basePath, chapters } from './content';

const navigation = [
  ['#body', 'Triết lý'],
  ['#experience', 'Trải nghiệm'],
  ['#bana', 'BANA'],
  ['#membership', 'Membership'],
];
const ramp = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));

export function Journey() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [engine, setEngine] = useState('static');

  useEffect(() => {
    const surface = canvas.current;
    const hud = shell.current;
    if (!surface || !hud) return;
    const sections = chapters.map(({ id }) => document.getElementById(id)!);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    const cta = sections[0].querySelector<HTMLElement>('.scroll-prompt');
    const openingProperties = ['studio', 'title', 'tagline', 'tagline-rise', 'cta', 'cta-rise'];
    const magnet = { x: { value: 0, velocity: 0 }, y: { value: 0, velocity: 0 }, light: { value: 0, velocity: 0 } };
    const magnetTarget = { x: 0, y: 0, light: 0 };
    let positions: number[] = [];
    let frame = 0;
    let dirty = true;
    let index = -1;
    let disposed = false;
    let configuration = 0;
    let paint: null | (() => void) = null;
    let stop: null | (() => void) = null;
    const scroll = { progress: 0, index: 0, fraction: 0 };

    function clearOpening() {
      delete root.dataset.opening;
      for (const property of openingProperties) root.style.removeProperty(`--opening-${property}`);
    }

    function magnetAt(event: PointerEvent) {
      if (!cta || motion.matches || event.pointerType !== 'mouse') return;
      const box = cta.getBoundingClientRect();
      magnetTarget.x = (event.clientX - box.left) / box.width * 2 - 1;
      magnetTarget.y = (event.clientY - box.top) / box.height * 2 - 1;
      magnetTarget.light = 1;
      paint?.();
    }

    function releaseMagnet() {
      magnetTarget.x = magnetTarget.y = magnetTarget.light = 0;
      paint?.();
    }

    function renderOpening(cues: OpeningCues | null, dt: number) {
      if (cues) {
        const values = [cues.studio, cues.title, cues.tagline, cues.taglineRise, cues.cta, cues.ctaRise];
        openingProperties.forEach((property, i) => root.style.setProperty(`--opening-${property}`, values[i].toFixed(3)));
      } else if (root.dataset.opening === 'running') clearOpening();
      if (!cta || (!magnetTarget.light && magnet.light.value < .001)) return;
      advanceSpring(magnet.x, magnetTarget.x, dt, 18, .82);
      advanceSpring(magnet.y, magnetTarget.y, dt, 18, .82);
      advanceSpring(magnet.light, magnetTarget.light, dt, 16);
      cta.style.setProperty('--cta-x', `${(magnet.x.value * 5.5).toFixed(2)}px`);
      cta.style.setProperty('--cta-y', `${(magnet.y.value * 3.5).toFixed(2)}px`);
      cta.style.setProperty('--cta-light', (.14 * magnet.light.value).toFixed(3));
      cta.style.setProperty('--cta-light-x', `${50 + 46 * magnet.x.value}%`);
      cta.style.setProperty('--cta-light-y', `${50 + 44 * magnet.y.value}%`);
    }

    function update() {
      frame = 0;
      if (!dirty) return;
      dirty = false;
      const y = window.scrollY;
      let chapter = positions.length - 2;
      while (chapter > 0 && y < positions[chapter] - 1) chapter--;
      const span = positions[chapter + 1] - positions[chapter];
      const fraction = span > 0 ? ramp(y, positions[chapter], positions[chapter + 1]) : 1;
      const start = chapters[chapter].start;
      const end = chapters[chapter + 1]?.start ?? 1;
      scroll.progress = start + fraction * (end - start);
      scroll.index = chapter;
      scroll.fraction = fraction;
      if (chapter !== index) {
        sections[index]?.style.removeProperty('--phase');
        if (index === 0) releaseMagnet();
        index = chapter;
        setActive(chapter);
      }
      sections[chapter].style.setProperty('--phase', fraction.toFixed(4));
      for (let i = 1; i < sections.length - 1; i++) {
        const arrival = ramp(y + innerHeight - positions[i], .22 * innerHeight, .97 * innerHeight).toFixed(3);
        if (sections[i].style.getPropertyValue('--arrival') !== arrival) sections[i].style.setProperty('--arrival', arrival);
      }
      const p = scroll.progress;
      hud!.style.setProperty('--progress', p.toFixed(4));
      hud!.style.setProperty('--world-depth', (.29 * ramp(p, .037, .161) * (1 - ramp(p, .875, .981))).toFixed(3));
      const left = ramp(p, .243, .274) * (1 - ramp(p, .856, .904)) * (1 - .83 * ramp(p, .254, .302) * (1 - ramp(p, .405, .463)));
      const right = ramp(p, .251, .309) * (1 - ramp(p, .409, .459)) + .79 * ramp(p, .56, .636) * (1 - ramp(p, .715, .785));
      const subject = ramp(p, .575, .635) * (1 - ramp(p, .714, .765));
      const silhouette = ramp(p, .811, .836) * (1 - ramp(p, .852, .879));
      hud!.style.setProperty('--shade-left', (left * (1 - .41 * subject - .36 * silhouette)).toFixed(3));
      hud!.style.setProperty('--shade-right', (right * (1 - .28 * subject)).toFixed(3));
      const mobileShade = ramp(p, .072, .113) * (1 - ramp(p, .853, .906));
      hud!.style.setProperty('--shade-phone', (mobileShade * (1 - .42 * subject - .68 * silhouette)).toFixed(3));
      hud!.style.setProperty('--shade-bana', (ramp(p, .578, .624) * (1 - ramp(p, .709, .761)) * (1 - .53 * subject)).toFixed(3));
      hud!.style.setProperty('--body-shade', (ramp(p, .082, .101) * (1 - ramp(p, .24, .281))).toFixed(3));
    }

    function schedule() {
      dirty = true;
      if (paint) paint();
      else if (!frame) frame = requestAnimationFrame(update);
    }

    function measure() {
      const top = window.scrollY;
      positions = sections.map((section) => section.getBoundingClientRect().top + top);
      positions.push(document.documentElement.scrollHeight - innerHeight);
      schedule();
    }

    async function configure() {
      const attempt = ++configuration;
      stop?.();
      stop = paint = null;
      setEngine('static');
      if (motion.matches) {
        clearOpening();
        cta?.removeAttribute('style');
        return;
      }
      try {
        const { createWorld } = await import('../experience/world');
        if (disposed || attempt !== configuration) return;
        const world = createWorld(surface!, scroll, {
          syncScroll: update,
          ready(progress) {
            const play = progress < .005 && root.dataset.opening === 'pending';
            if (play) {
              root.dataset.opening = 'running';
              rememberOpening();
            } else clearOpening();
            setEngine('live');
            return play;
          },
          failure() {
            stop?.();
            stop = paint = null;
            clearOpening();
            cta?.removeAttribute('style');
            setEngine('static');
            schedule();
          },
          opening: renderOpening,
        });
        stop = world.dispose;
        cancelAnimationFrame(frame);
        frame = 0;
        paint = world.invalidate;
        schedule();
      } catch {
        if (!disposed && attempt === configuration) {
          clearOpening();
          setEngine('static');
        }
      }
    }

    function retryRestoredContext() {
      if (!stop) void configure();
    }

    measure();
    void configure();
    const observer = new ResizeObserver(measure);
    const main = document.getElementById('main');
    if (main) observer.observe(main);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measure);
    motion.addEventListener('change', configure);
    surface.addEventListener('webglcontextrestored', retryRestoredContext);
    cta?.addEventListener('pointermove', magnetAt, { passive: true });
    cta?.addEventListener('pointerleave', releaseMagnet);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stop?.();
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measure);
      motion.removeEventListener('change', configure);
      surface.removeEventListener('webglcontextrestored', retryRestoredContext);
      cta?.removeEventListener('pointermove', magnetAt);
      cta?.removeEventListener('pointerleave', releaseMagnet);
      cta?.removeAttribute('style');
      if (root.dataset.opening === 'running') clearOpening();
    };
  }, []);

  const contact = <a href={`${basePath}/lien-he/`} className="contact-button" onClick={() => setOpen(false)}>Liên hệ</a>;

  return <div className="journey-ui" data-engine={engine} data-chapter={chapters[active].id} ref={shell}>
    <div className="visual-world" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="world-shade" />
    </div>
    <header className="site-header" onKeyDown={(event) => {
      if (event.key === 'Escape' && open && !(event.target as HTMLElement).closest('dialog[open]')) {
        setOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="nav-inner">
        <a href="#origin" className="wordmark" aria-label="BFit, về đầu trang" onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${basePath}/brand.svg`} width="35" height="27" alt="" /><span>BFIT</span>
        </a>
        <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="navigation" ref={menuButton} onClick={() => setOpen(!open)}>{open ? 'Đóng' : 'Menu'}<span aria-hidden="true" /></button>
        <nav id="navigation" className="navigation" data-open={open}>
          {navigation.map(([href, label]) => <a key={href} href={href} aria-current={href === `#${chapters[active].id}` || (href === '#body' && active >= 1 && active <= 3) ? 'location' : undefined} onClick={() => setOpen(false)}>{label}</a>)}
          <div className="mobile-contact">{contact}</div>
        </nav>
        <div className="desktop-contact">{contact}</div>
      </div>
      <div className="reading-progress" aria-hidden="true" />
    </header>
    <nav className="chapter-rail" aria-label="Các chương">
      {chapters.map(({ id, title }, i) => <a key={id} href={`#${id}`} aria-label={title} aria-current={i === active ? 'location' : undefined}><span aria-hidden="true">{title}</span></a>)}
    </nav>
    <div className="chapter-count" aria-hidden="true"><span>{String(active + 1).padStart(2, '0')}</span><i />08</div>
  </div>;
}
