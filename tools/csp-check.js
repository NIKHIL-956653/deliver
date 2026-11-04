// tools/csp-check.js — the production Content-Security-Policy must not break the app.
//
//   node tools/csp-check.js
//
// Loads the game under the headers from netlify.toml (both renderers), starts a
// quick match and plays a move, and fails on any CSP violation or page error.
const { chromium } = require('playwright');
const { serve } = require('./lib/static-server');

const fail = msg => { console.error('FAIL: ' + msg); process.exitCode = 1; };

async function run(browser, url, renderer) {
  const context = await browser.newContext();
  await context.addInitScript(r => {
    localStorage.setItem('neon_renderer', r);
    localStorage.setItem('neon_renderer_migrated', '1');
  }, renderer);
  const page = await context.newPage();
  const problems = [];
  page.on('console', msg => { if (/Content Security Policy|Refused to/.test(msg.text())) problems.push(msg.text()); });
  page.on('pageerror', err => problems.push('pageerror: ' + err.message));

  await page.goto(url);
  await page.locator('#startGameBtn').click({ timeout: 20000 });
  await page.waitForFunction(() => document.getElementById('gameView')?.classList.contains('active'), null, { timeout: 10000 });
  const { gpuOn, webgl } = await page.evaluate(() => ({
    gpuOn: document.body.classList.contains('gpu-on'),
    webgl: !!document.createElement('canvas').getContext('webgl'),
  }));
  // PixiJS needs 'unsafe-eval'; a too-strict policy makes it throw at init and
  // the game quietly drops to the DOM board. Treat that as a failure.
  if (renderer === 'gpu' && webgl && !gpuOn) problems.push('GPU renderer did not start although WebGL is available');
  if (renderer === 'classic') {
    await page.locator('#board .cell').first().dispatchEvent('click');
    await page.waitForFunction(() => /turn/.test(document.getElementById('statusText')?.textContent || ''), null, { timeout: 5000 });
  }
  await page.waitForTimeout(1500);
  await context.close();
  return { gpuOn, problems };
}

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    for (const renderer of ['gpu', 'classic']) {
      const { gpuOn, problems } = await run(browser, server.url, renderer);
      if (problems.length) fail(`${renderer} renderer: ${problems.join(' | ')}`);
      else console.log(`ok: ${renderer} renderer (gpu-on=${gpuOn}) loads and plays under the production CSP`);
    }
    if (!process.exitCode) console.log('PASS: no CSP violations or page errors');
  } catch (err) {
    fail(err.message);
  } finally {
    await browser.close();
    server.close();
  }
})();
