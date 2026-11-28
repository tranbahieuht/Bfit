'use client';

import { useEffect, useRef, useState } from 'react';
import { basePath, chapters } from './content';
import { MemberAccess } from './Membership';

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
    let positions: number[] = [];
    let frame = 0;
    let index = -1;
    let disposed = false;
    let configuration = 0;
    let paint: null | (() => void) = null;
    let stop: null | (() => void) = null;
    const scroll = { progress: 0, index: 0, fraction: 0 };

    function update() {
      frame = 0;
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
        index = chapter;
        setActive(chapter);
      }
      sections[chapter].style.setProperty('--phase', fraction.toFixed(4));
      const p = scroll.progress;
      hud!.style.setProperty('--progress', p.toFixed(4));
      const left = ramp(p, .243, .274) * (1 - ramp(p, .856, .904)) * (1 - .83 * ramp(p, .254, .302) * (1 - ramp(p, .405, .463)));
      const right = ramp(p, .251, .309) * (1 - ramp(p, .409, .459)) + .79 * ramp(p, .56, .636) * (1 - ramp(p, .715, .785));
      hud!.style.setProperty('--shade-left', left.toFixed(3));
      hud!.style.setProperty('--shade-right', right.toFixed(3));
      hud!.style.setProperty('--shade-phone', (ramp(p, .072, .113) * (1 - ramp(p, .853, .906))).toFixed(3));
      hud!.style.setProperty('--shade-bana', (ramp(p, .578, .624) * (1 - ramp(p, .709, .761))).toFixed(3));
      hud!.style.setProperty('--entry-light', ramp(p, .038, .09).toFixed(3));
      hud!.style.setProperty('--body-shade', (ramp(p, .082, .101) * (1 - ramp(p, .24, .281))).toFixed(3));
      paint?.();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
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
      if (motion.matches) return;
      try {
        const { createWorld } = await import('../experience/world');
        if (disposed || attempt !== configuration) return;
        const world = createWorld(surface!, scroll, () => setEngine('live'), () => setEngine('static'));
        stop = world.dispose;
        paint = world.invalidate;
        schedule();
      } catch {
        // The semantic page and original mark are visible whenever the renderer is unavailable.
        if (!disposed && attempt === configuration) setEngine('static');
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
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stop?.();
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measure);
      motion.removeEventListener('change', configure);
      surface.removeEventListener('webglcontextrestored', retryRestoredContext);
    };
  }, []);

  return <div className="journey-ui" data-engine={engine} data-chapter={chapters[active].id} ref={shell}>
    <div className="visual-world" aria-hidden="true">
      <picture className="static-atmosphere">
        <source media="(max-aspect-ratio: 22/25)" srcSet={`${basePath}/atmosphere-mobile.webp`} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${basePath}/atmosphere-desktop.webp`} alt="" decoding="async" fetchPriority="low" />
      </picture>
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
          <div className="mobile-login"><MemberAccess /></div>
        </nav>
        <div className="desktop-login"><MemberAccess /></div>
      </div>
      <div className="reading-progress" aria-hidden="true" />
    </header>
    <nav className="chapter-rail" aria-label="Các chương">
      {chapters.map(({ id, title }, i) => <a key={id} href={`#${id}`} aria-label={title} aria-current={i === active ? 'location' : undefined}><span aria-hidden="true">{title}</span></a>)}
    </nav>
    <div className="chapter-count" aria-hidden="true"><span>{String(active + 1).padStart(2, '0')}</span><i />08</div>
  </div>;
}
