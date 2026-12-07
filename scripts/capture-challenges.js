import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    await page.goto('http://127.0.0.1:3000');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.hero-copy').screenshot({ path: `/private/tmp/potup-hero-final-${width}.png` });
    await page.locator('#challenges').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('.challenge-card img')].every(img => img.complete && img.naturalWidth > 0));
    await page.locator('#challenges').screenshot({ path: `/private/tmp/potup-challenges-${width}.png` });
    console.log(`Captured hero and challenge cards at ${width}px.`);
    await page.close();
  }
} finally { await browser.close(); }
