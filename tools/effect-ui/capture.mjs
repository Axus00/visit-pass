import { mkdir, rename, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { chromium } from 'playwright';

import { matrix } from './matrix.mjs';

const [stage, origin] = process.argv.slice(2);
if (
  !['before', 'repeat', 'after'].includes(stage) ||
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
)
  throw new Error(
    'Expected before|repeat|after and an isolated loopback origin'
  );
const directory = resolve('.cache/effect-ui', stage);
if (
  stage !== 'after' &&
  (await stat(resolve('.cache/effect-ui/baseline.json')).catch(() => false))
)
  throw new Error('Baseline already sealed');
const { openScene } = await import('./scenarios.mjs');
await mkdir(directory, { recursive: true });
// Partial raster re-rasters only the invalidated part of a tile, so antialiased
// edges near an earlier repaint (a focus ring that moved on) depended on how
// frames happened to coalesce. Full-tile raster makes every capture repeatable.
const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  for (const item of matrix) {
    const { width, height, theme, file, scene } = item;
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      colorScheme: theme,
      reducedMotion: 'reduce',
      locale: 'es-CO',
      timezoneId: 'America/Bogota',
    });
    try {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.setFixedTime(new Date('2026-01-15T17:00:00Z'));
      await page.addInitScript(
        (pref) => localStorage.setItem('visit-pass:theme', pref),
        theme
      );
      await openScene(page, origin, scene);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => image.decode()));
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        );
      });
      const isDark = await page.evaluate(() =>
        document.documentElement.classList.contains('dark')
      );
      if (isDark !== (theme === 'dark')) throw new Error('Theme mismatch');
      if (errors.length && scene !== 'route-error')
        throw new Error('Uncaught browser error');
      const path = resolve(directory, file);
      await page.screenshot({
        path: path + '.tmp',
        type: 'png',
        animations: 'disabled',
        caret: 'hide',
        scale: 'css',
        timeout: 15000,
      });
      await rename(path + '.tmp', path);
      console.log(file);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
