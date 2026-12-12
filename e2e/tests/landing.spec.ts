import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf-8');
const DENY = (JSON.parse(read('config/denylist.json')).patterns as { id: string; regex_b64: string; flags: string }[]).map((p) => ({
  id: p.id, rx: new RegExp(Buffer.from(p.regex_b64, 'base64').toString('utf-8'), p.flags.includes('i') ? 'i' : ''),
}));
const DEVICES = [[320, 728], [390, 844], [768, 1024], [1440, 900], [1920, 1080]] as const;
const POSTER = 'img[src="/media/hero-evidence-folio.webp"]';
const CAPTIONS = '/media/vendor-audit-pitch.en.vtt';
const CHAPTER_THREE = 'Every passing check demands an exact quote from the document.';

const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    const egress: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.context().on('request', (r) => {
      const url = new URL(r.url());
      if (['http:', 'https:'].includes(url.protocol) && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
        egress.push(url.href);
      }
    });
    await use(page);
    expect.soft(errors, 'Console and page errors').toEqual([]);
    expect.soft(egress, 'External requests').toEqual([]);
  },
});

async function openLanding(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('hero-open-console')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function mountStage(page: Page) {
  // Include the lazy controls in the audit and wait for the first draw or poster.
  const stage = page.locator('.folio-plate');
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.getByRole('group', { name: 'Evidence folio view' })).toBeVisible();
  await expect(stage.locator('canvas:not([data-ready="true"])')).toHaveCount(0);
  return stage.locator('canvas');
}

async function expectPoster(page: Page) {
  const poster = page.locator(POSTER);
  await expect(poster).toBeVisible();
  await poster.evaluate((img: HTMLImageElement) => img.decode());
}

for (const [width, height] of DEVICES) {
  for (const theme of ['light', 'dark'] as const) {
    test(`landing ${width}x${height} ${theme}: WCAG 2.2 AA, layout, touch targets and copy`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openLanding(page);
      if (theme === 'dark') await page.getByTestId('landing-theme-toggle').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await mountStage(page);

      const layout = await page.evaluate(() => {
        const root = document.documentElement;
        const glass = [...document.querySelectorAll('*')].filter((el) => {
          const value = getComputedStyle(el).backdropFilter;
          return value && value !== 'none';
        }).map((el) => el.outerHTML.slice(0, 100));
        const small: string[] = [];
        if (window.innerWidth <= 960) {
          const controls = document.querySelectorAll('button, a[href], input, select, textarea, summary, [role=button], [role=link]');
          for (const el of controls) {
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height || getComputedStyle(el).visibility !== 'visible') continue;
            if (rect.width < 44 || rect.height < 44) {
              small.push(`${el.outerHTML.slice(0, 100)} ${rect.width}x${rect.height}`);
            }
          }
        }
        return { width: root.clientWidth, scrollWidth: Math.max(root.scrollWidth, document.body.scrollWidth), glass, small };
      });
      expect.soft(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
      expect.soft(layout.glass, 'Elements with backdrop filters').toEqual([]);
      expect.soft(layout.small, 'Touch targets below 44x44').toEqual([]);

      const text = await page.locator('body').innerText();
      expect.soft(DENY.filter((d) => d.rx.test(text)).map((d) => d.id)).toEqual([]);
      const pitch = page.locator('#pitch');
      await expect(pitch).toBeVisible();
      await expect.soft(pitch).not.toContainText(/PDF/i);

      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) }))).toEqual([]);
    });
  }
}

test('pitch film plays, seeks to chapter three and exposes five transcript items', async ({ page }) => {
  await openLanding(page);
  const pitch = page.locator('#pitch');
  const video = pitch.getByTestId('pitch-video');
  await expect(video).toBeVisible();
  await expect(video.locator('source').nth(0)).toHaveAttribute('type', 'video/mp4');
  await expect(video.locator('source').nth(1)).toHaveAttribute('type', 'video/webm');
  await expect(video.locator('track[kind="captions"]')).toHaveAttribute('src', CAPTIONS);
  const response = await page.request.get(CAPTIONS);
  expect(response.ok()).toBe(true);
  const captions = await response.text();
  expect(captions).toContain(CHAPTER_THREE);
  expect(captions).not.toMatch(/PDF/i);

  await video.evaluate((v: HTMLVideoElement) => { v.muted = true; });
  await pitch.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(600);
  const playback = await video.evaluate((v: HTMLVideoElement) => ({
    error: v.error?.code ?? null, mp4: v.canPlayType('video/mp4'), paused: v.paused,
    readyState: v.readyState, duration: v.duration, time: v.currentTime,
  }));
  expect(playback.error).toBeNull();
  expect(!playback.paused || playback.readyState >= 1).toBe(true);
  expect(playback.duration).toBeCloseTo(30, 1);
  if (playback.mp4) {
    expect(playback.paused).toBe(false);
    expect(playback.time).toBeGreaterThan(0);
  }

  const band = pitch.locator('.pitch-captions');
  await expect(band).not.toContainText(CHAPTER_THREE);
  await pitch.getByTestId('pitch-chapter-3').click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThanOrEqual(11);
  await expect(band).toBeVisible();
  await expect(band).toContainText(CHAPTER_THREE);

  const transcript = pitch.getByTestId('pitch-transcript');
  await transcript.locator('summary').click();
  const items = transcript.locator('p');
  await expect(items).toHaveCount(5);
  await expect(items.nth(2)).toBeVisible();
  await expect(items.nth(2)).toContainText(CHAPTER_THREE);
  await expect(transcript).not.toContainText(/PDF/i);
});

test('live proof recalculates after a deletion and rejects every forged claim', async ({ page }) => {
  await openLanding(page);
  const score = page.getByTestId('proof-score');
  const verified = page.getByTestId('proof-verified');
  await expect(score).toContainText('54.3');
  await expect(verified).toContainText('30 / 40');
  await page.getByTestId('proof-mode-delete').click();
  await expect(score).toContainText('51.4');
  await expect(verified).toContainText('29 / 40');
  await page.getByTestId('proof-mode-attack').click();
  const verdict = page.getByTestId('proof-verdict');
  await expect(verdict).toContainText(/\b40\s+rejected\b/i);
  await expect(verdict).toContainText(/\b0\s+promoted\b/i);
});

test('Three.js hero shows a canvas or the evidence folio poster', async ({ page }) => {
  await openLanding(page);
  const canvas = await mountStage(page);
  if (await canvas.count()) await expect(canvas).toBeVisible();
  else await expectPoster(page);
});

test('the evidence folio poster renders without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        if (args[0] === 'webgl' || args[0] === 'webgl2') return null;
        return Reflect.apply(target, canvas, args);
      },
    });
  });
  await openLanding(page);
  const canvas = await mountStage(page);
  await expect(canvas).toHaveCount(0);
  await expectPoster(page);
});

test('reduced motion leaves the pitch film paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLanding(page);
  await mountStage(page);
  const video = page.getByTestId('pitch-video');
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('autoplay', false);
  await expect(video).toHaveJSProperty('paused', true);
  expect(await video.evaluate((v: HTMLVideoElement) => v.played.length)).toBe(0);
});

test('the hero opens the console on triage', async ({ page }) => {
  await openLanding(page);
  await page.getByTestId('hero-open-console').click();
  await expect(page).toHaveURL((url) => url.pathname === '/console');
  await expect(page.getByTestId('panel-triage')).toBeVisible();
});
