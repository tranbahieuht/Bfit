'use client';

import { useEffect, useRef, useState } from 'react';
import { advanceSpring, type OpeningCues } from '../experience/entry-motion';
import { createGenesis } from '../experience/genesis';
import { createReadiness, measure } from '../experience/readiness';
import { basePath, chapters } from './content';

const navigation = [
  ['#body', 'Triết lý'],
  ['#experience', 'Trải nghiệm'],
  ['#bana', 'BANA'],
  ['#membership', 'Membership'],
];
const ramp = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const setNumber = (style: CSSStyleDeclaration, property: string, value: number, digits = 3) => {
  const next = value.toFixed(digits);
  if (style.getPropertyValue(property) !== next) style.setProperty(property, next);
};

export function Journey() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const loading = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [engine, setEngine] = useState('static');

  useEffect(() => {
    const surface = canvas.current;
    const hud = shell.current;
    const overlay = loading.current;
    if (!surface || !hud || !overlay) return;
    const sections = chapters.map(({ id }) => document.getElementById(id)!);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    const cta = sections[0].querySelector<HTMLElement>('.scroll-prompt');
    const main = document.getElementById('main');
    const fallback = hud.querySelector<HTMLElement>('.genesis-fallback');
    const skip = overlay.querySelector<HTMLButtonElement>('button');
    const blocked = document.querySelectorAll<HTMLElement>('[data-genesis-block]');
    const openingProperties = ['studio', 'title', 'tagline', 'tagline-rise', 'cta', 'cta-rise'];
    const magnet = { x: { value: 0, velocity: 0 }, y: { value: 0, velocity: 0 }, light: { value: 0, velocity: 0 } };
    const magnetTarget = { x: 0, y: 0, light: 0 };
    let positions: number[] = [];
    let frame = 0;
    let dirty = true;
    let index = -1;
    let visualIndex = -1;
    let presented = NaN;
    let viewportHeight = 0;
    let anchorUntil = 0;
    let ctaBox: DOMRect | undefined;
    let disposed = false;
    const initialGenesis = root.dataset.genesis;
    let configuration = 0;
    let startup: AbortController | undefined;
    let presentation: ReturnType<typeof createGenesis> | undefined;
    let deadline = 0;
    let paint: null | (() => void) = null;
    let stop: null | (() => void) = null;
    const scroll = { progress: 0, index: 0, navigation: false };

    function clearOpening() {
      for (const property of openingProperties) root.style.removeProperty(`--opening-${property}`);
    }

    function magnetAt(event: PointerEvent) {
      if (!cta || motion.matches || event.pointerType !== 'mouse') return;
      const box = ctaBox ??= cta.getBoundingClientRect();
      magnetTarget.x = (event.clientX - box.left) / box.width * 2 - 1;
      magnetTarget.y = (event.clientY - box.top) / box.height * 2 - 1;
      magnetTarget.light = 1;
    }

    function releaseMagnet() {
      magnetTarget.x = magnetTarget.y = magnetTarget.light = 0;
    }

    function renderOpening(cues: OpeningCues | null, dt: number) {
      if (cues) {
        const values = [cues.studio, cues.title, cues.tagline, cues.taglineRise, cues.cta, cues.ctaRise];
        openingProperties.forEach((property, i) => root.style.setProperty(`--opening-${property}`, values[i].toFixed(3)));
      }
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
      scroll.navigation = performance.now() < anchorUntil;
      if (chapter !== index) {
        if (index === 0) releaseMagnet();
        index = chapter;
        setActive(chapter);
      }
      setNumber(hud!.style, '--progress', scroll.progress, 4);
      if (!paint) present(scroll.progress);
    }

    function present(p: number) {
      if (p === presented) return;
      presented = p;
      let chapter = chapters.length - 1;
      while (chapter > 0 && p < chapters[chapter].start) chapter--;
      const start = chapters[chapter].start;
      const end = chapters[chapter+1]?.start ?? 1;
      const fraction = ramp(p,start,end);
      const y = positions[chapter] + (positions[chapter+1] - positions[chapter])*fraction;
      if (visualIndex !== chapter) {
        sections[visualIndex]?.style.removeProperty('--phase');
        visualIndex = chapter;
      }
      setNumber(sections[chapter].style,'--phase',fraction,4);
      for (let i = 1; i < sections.length - 1; i++) {
        const arrival = ramp(y + viewportHeight - positions[i], .22 * viewportHeight, .97 * viewportHeight);
        setNumber(sections[i].style,'--arrival',arrival);
      }
      const style = hud!.style;
      setNumber(style,'--world-depth',.29 * ramp(p, .037, .161) * (1 - ramp(p, .875, .981)));
      const left = ramp(p, .243, .274) * (1 - ramp(p, .856, .904)) * (1 - .83 * ramp(p, .254, .302) * (1 - ramp(p, .405, .463)));
      const right = ramp(p, .251, .309) * (1 - ramp(p, .409, .459)) + .79 * ramp(p, .56, .636) * (1 - ramp(p, .715, .785));
      const subject = ramp(p, .575, .635) * (1 - ramp(p, .714, .765));
      const silhouette = ramp(p, .811, .836) * (1 - ramp(p, .852, .879));
      setNumber(style,'--shade-left',left * (1 - .41 * subject - .36 * silhouette));
      setNumber(style,'--shade-right',right * (1 - .28 * subject));
      const mobileShade = ramp(p, .072, .113) * (1 - ramp(p, .853, .906));
      setNumber(style,'--shade-phone',mobileShade * (1 - .42 * subject - .68 * silhouette));
      setNumber(style,'--shade-bana',ramp(p, .578, .624) * (1 - ramp(p, .709, .761)) * (1 - .53 * subject));
      setNumber(style,'--body-shade',ramp(p, .082, .101) * (1 - ramp(p, .24, .281)));
    }

    function schedule() {
      dirty = true;
      ctaBox = undefined;
      if (!paint && !frame) frame = requestAnimationFrame(update);
    }

    function measureLayout() {
      const top = window.scrollY;
      presented = NaN;
      positions = sections.map((section) => section.getBoundingClientRect().top + top);
      viewportHeight = innerHeight;
      positions.push(document.documentElement.scrollHeight - viewportHeight);
      schedule();
    }

    function anchorIntent(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
      if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        anchorUntil = performance.now() + 1200;
      }
    }

    function release(mode: 'live' | 'static') {
      const hadFocus = overlay!.contains(document.activeElement);
      clearTimeout(deadline);
      root.dataset.genesis = mode;
      setEngine(mode);
      presentation?.dispose();
      presentation = undefined;
      clearOpening();
      blocked.forEach((element) => { element.inert = false; });
      if (hadFocus) main?.focus({ preventScroll: true });
      schedule();
      performance.mark('bfit:entry-' + mode);
    }

    function staticEntry(notify = true) {
      startup?.abort();
      stop?.();
      stop = paint = null;
      setEngine('static');
      cta?.removeAttribute('style');
      if (notify && fallback) fallback.textContent = 'Đã mở phiên bản tĩnh của BFit.';
      release('static');
    }

    async function configure(event?: MediaQueryListEvent | Event) {
      const attempt = ++configuration;
      startup?.abort();
      stop?.();
      stop = paint = null;
      setEngine('static');
      if (motion.matches || (!event && attempt === 1 && root.dataset.genesis === 'static')) {
        staticEntry(false);
        return;
      }

      const controller = new AbortController();
      startup = controller;
      const { signal } = controller;
      root.dataset.genesis = 'loading';
      blocked.forEach((element) => { element.inert = true; });
      if (fallback) fallback.textContent = '';
      if (presentation) presentation.dispose();
      const cinematic = createGenesis(overlay!, () => release('live'));
      presentation = cinematic;
      const readiness = createReadiness((value) => {
        if (!signal.aborted) cinematic.progress(value);
      });
      clearTimeout(deadline);
      deadline = window.setTimeout(() => {
        performance.mark('bfit:preparation-timeout');
        staticEntry();
      }, 32_000);
      try {
        const { createWorld } = await measure('world-module', () => import('../experience/world'));
        signal.throwIfAborted();
        const world = await measure('world-shell:build', () => createWorld(surface!, scroll, {
          syncScroll: update,
          present,
          cues() { return presentation?.cues() ?? null; },
          preview() {
            cinematic.revealWorld();
            setEngine('preview');
          },
          failure() { if (attempt === configuration && !disposed) staticEntry(); },
          opening: renderOpening,
        }));
        stop = world.dispose;
        cancelAnimationFrame(frame);
        frame = 0;
        paint = world.invalidate;
        update();
        if (scroll.progress > .005) cinematic.skipIntro();
        await world.prepare(readiness, signal);
        signal.throwIfAborted();
        clearTimeout(deadline);
        if (scroll.progress > .005) cinematic.skipIntro();
        cinematic.revealWorld();
        setEngine('preview');
        world.start();
      } catch (error) {
        if (!disposed && attempt === configuration && !signal.aborted) {
          performance.mark('bfit:preparation-failed', { detail: String(error) });
          staticEntry();
        }
      }
    }

    function skipCinematic() { staticEntry(); }

    function retryRestoredContext() {
      if (!stop && !motion.matches) void configure(new Event('webglcontextrestored'));
    }

    measureLayout();
    void configure();
    const observer = new ResizeObserver(measureLayout);
    if (main) observer.observe(main);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measureLayout);
    document.addEventListener('click',anchorIntent);
    motion.addEventListener('change', configure);
    surface.addEventListener('webglcontextrestored', retryRestoredContext);
    skip?.addEventListener('click', skipCinematic);
    cta?.addEventListener('pointermove', magnetAt, { passive: true });
    cta?.addEventListener('pointerleave', releaseMagnet);
    return () => {
      disposed = true;
      startup?.abort();
      clearTimeout(deadline);
      presentation?.dispose();
      clearOpening();
      blocked.forEach((element) => { element.inert = false; });
      if (initialGenesis) root.dataset.genesis = initialGenesis;
      else delete root.dataset.genesis;
      cancelAnimationFrame(frame);
      stop?.();
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measureLayout);
      document.removeEventListener('click',anchorIntent);
      motion.removeEventListener('change', configure);
      surface.removeEventListener('webglcontextrestored', retryRestoredContext);
      cta?.removeEventListener('pointermove', magnetAt);
      cta?.removeEventListener('pointerleave', releaseMagnet);
      cta?.removeAttribute('style');
      skip?.removeEventListener('click', skipCinematic);
    };
  }, []);

  const contact = <a href={`${basePath}/lien-he/`} className="contact-button" onClick={() => setOpen(false)}>Liên hệ</a>;

  return <div className="journey-ui" data-engine={engine} data-chapter={chapters[active].id} ref={shell}>
    <div className="visual-world" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="world-shade" />
    </div>
    <header className="site-header" data-genesis-block onKeyDown={(event) => {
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
    <nav className="chapter-rail" data-genesis-block aria-label="Các chương">
      {chapters.map(({ id, title }, i) => <a key={id} href={`#${id}`} aria-label={title} aria-current={i === active ? 'location' : undefined}><span aria-hidden="true">{title}</span></a>)}
    </nav>
    <div className="chapter-count" data-genesis-block aria-hidden="true"><span>{String(active + 1).padStart(2, '0')}</span><i />08</div>
    <div className="genesis" ref={loading} role="region" aria-label="BFIT — The Genesis">
      <div className="genesis-veil" aria-hidden="true"><canvas /></div>
      <div className="genesis-readout">
        <p className="genesis-caption" lang="en">BFIT <span /> The Genesis</p>
        <p className="genesis-phase" lang="en">The Awakening</p>
        <div role="progressbar" aria-label="Đang chuẩn bị trải nghiệm" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
          <output aria-hidden="true">0%</output>
        </div>
      </div>
      <button type="button" id="genesis-skip">Mở phiên bản tĩnh</button>
    </div>
    <p className="genesis-fallback" role="status" />
  </div>;
}
