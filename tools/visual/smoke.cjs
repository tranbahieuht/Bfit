const { chromium } = require(process.env.BFIT_PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const url = process.argv[2];
if (!url) throw new Error('Pass a URL for the production preview.');
const timeout = 15000;
const surface = '.visual-world canvas';
const engine = (page, mode) => page.waitForSelector(`.journey-ui[data-engine=${mode}]`, {timeout, state: 'attached'});
const chapter = (page, id) => page.waitForSelector(`.journey-ui[data-chapter=${id}]`, {timeout, state: 'attached'});
const report = [];
const passed = (label) => { report.push(label); console.log(label); };

async function desktop(browser) {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await engine(page, 'live');
    await page.waitForFunction(() => !document.documentElement.dataset.opening);
    await page.locator('.scroll-prompt').focus();
    await page.keyboard.press('Enter');
    await chapter(page, 'body');
    assert.equal(new URL(page.url()).hash, '#body');
    await page.waitForSelector(`${surface}[data-spatial-subject="body"]`, {timeout, state: 'attached'});
    const previousScroll = await page.evaluate(() => scrollY);
    await page.mouse.move(720, 470);
    await page.mouse.wheel(0, 180);
    await page.waitForFunction((top) => scrollY > top + 50, previousScroll);
    await page.locator('#navigation a[href="#bana"]').click();
    await chapter(page, 'bana');
    await page.waitForSelector(`${surface}[data-spatial-subject="bana"]`, {timeout, state: 'attached'});
    passed('Cold opening, native wheel, keyboard BODY anchor and BANA anchor load the spatial meshes');

    for (const [position, landmark] of [[1, 'membership'], [.21, 'body'], [.89, 'return'], [0, 'origin']]) {
      await page.evaluate((position) => scrollTo({top: (document.documentElement.scrollHeight-innerHeight)*position, behavior: 'instant'}), position);
      await chapter(page, landmark);
    }
    await engine(page, 'live');
    assert.equal(await page.locator(surface).count(), 1);
    passed('Rapid forward and reverse jumps with a persistent canvas');

    // Instrument only this page to verify the renderer's visibility handler without OS focus automation.
    const paused = await page.evaluate(async (selector) => {
      const gl = document.querySelector(selector).getContext('webgl2');
      let count = 0;
      const clear = gl.clear;
      gl.clear = function (...args) { count++; return clear.apply(this, args); };
      Object.defineProperty(document, 'hidden', {configurable: true, value: true});
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 450));
      const pausedCount = count;
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 550));
      gl.clear = clear;
      return {pausedCount, resumed: count > pausedCount};
    }, surface);
    assert.deepEqual(paused, {pausedCount: 0, resumed: true});
    passed('Simulated visibility event pauses GL clears and resumes them on return');

    await page.emulateMedia({reducedMotion: 'reduce'});
    await engine(page, 'static');
    await page.emulateMedia({reducedMotion: 'no-preference'});
    await engine(page, 'live');
    passed('Live reduced-motion preference change switches between static and 3D views');

    const restored = await page.evaluate(async (selector) => {
      const canvas = document.querySelector(selector);
      const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      if (!extension) return false;
      const lost = new Promise((resolve) => canvas.addEventListener('webglcontextlost', resolve, {once: true}));
      extension.loseContext();
      await lost;
      await new Promise((resolve) => setTimeout(resolve, 900));
      const staticDuringLoss = document.querySelector('.journey-ui').dataset.engine === 'static';
      extension.restoreContext();
      return staticDuringLoss;
    }, surface);
    assert.equal(restored, true);
    await engine(page, 'live');
    passed('Forced WebGL loss shows static art and the same canvas recovers');

    await page.locator('#navigation a[href="#membership"]').click();
    await chapter(page, 'membership');
    const contact = await page.locator('.desktop-contact .contact-button').getAttribute('href');
    const links = page.locator('.membership-plan-link');
    assert.equal(await links.count(), 2);
    for (const [index, plan] of ['monthly', '90-days'].entries()) {
      const destination = new URL(contact, url);
      destination.searchParams.set('plan', plan);
      await links.nth(index).click();
      await page.waitForURL(destination.href);
      await page.waitForFunction((plan) => document.querySelector('select[name=membershipPlan]')?.value === plan, plan);
      if (index === 0) await page.goBack({waitUntil: 'domcontentloaded'});
    }
    passed('Both membership plans open the contact page with the corresponding plan selected');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

async function mobile(browser) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  try {
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await engine(page, 'live');
    const input = await page.context().newCDPSession(page);
    await input.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: 190, y: 690}]});
    for (const y of [640, 560, 490, 370, 300]) {
      await input.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: 190, y}]});
    }
    await input.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await input.detach();
    await page.waitForFunction(() => scrollY > 100);
    passed('Native swipe scrolls the emulated touch viewport');

    await page.setViewportSize({width: 844, height: 390});
    await page.waitForFunction(() => document.documentElement.scrollWidth === 844);
    await engine(page, 'live');
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForFunction(() => document.documentElement.scrollWidth === 390);
    passed('Emulated touch viewport resizes from portrait to landscape and back');

    await page.locator('.menu-toggle').click();
    await page.locator('.mobile-contact .contact-button').click();
    await page.waitForURL('**/lien-he/');
    const form = page.locator('form.consultation-form');
    await form.locator('[name=name]').fill('BFit QA');
    await form.locator('[name=contact][type=email]').fill('sample@example.com');
    await form.locator('select[name=channel]').selectOption('phone');
    await form.locator('[name=contact][type=tel]').fill('0912345678');
    await form.locator('[name=goal]').fill('Visual regression check');
    await form.locator('[name=consent]').check();
    await form.locator('.consultation-privacy').click();
    assert.equal(await form.locator('.privacy-copy').isVisible(), true);
    await page.locator('.contact-back').click();
    await page.waitForURL(url);
    passed('Mobile menu opens the contact page, form accepts email or phone, and the home link returns');
  } finally { await page.close(); }
}

async function fallback(browser) {
  const page = await browser.newPage({reducedMotion: 'reduce'});
  try {
    await page.goto(url, {waitUntil: 'networkidle'});
    await engine(page, 'static');
    assert.equal(await page.locator(surface).getAttribute('data-engine'), null);
    passed('Cold reduced-motion page loads without initializing WebGL');
    for (const id of ['body', 'mind', 'time', 'bana']) {
      await page.locator('#' + id).evaluate((element) => element.scrollIntoView({behavior: 'instant'}));
      await chapter(page, id);
      const art = await page.locator('.visual-world').evaluate(async (element) => {
        const background = getComputedStyle(element, '::before').backgroundImage;
        const url = /url\("([^"]+)"\)/.exec(background)?.[1];
        if (!url) return null;
        const image = new Image();
        image.src = url;
        await image.decode();
        return {url, width: image.naturalWidth};
      });
      assert.match(art?.url ?? '', new RegExp('sky-' + id));
      assert.ok(art.width >= 700);
    }
    passed('All four interior chapters load their baked atmosphere in reduced-motion mode');
  } finally { await page.close(); }
  const disabled = await chromium.launch({channel: 'chrome', args: ['--disable-webgl']});
  try {
    const page = await disabled.newPage();
    await page.goto(url, {waitUntil: 'networkidle'});
    await engine(page, 'static');
    assert.equal(await page.evaluate(() => document.createElement('canvas').getContext('webgl2') === null), true);
    await page.locator('.desktop-contact .contact-button').click();
    await page.waitForURL('**/lien-he/');
    passed('WebGL-disabled browser can access the static site and contact form');
  } finally { await disabled.close(); }
}

async function main() {
  const browser = await chromium.launch({channel: 'chrome', args: ['--enable-webgl', '--enable-unsafe-swiftshader']});
  try {
    await desktop(browser);
    await mobile(browser);
    await fallback(browser);
    if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
