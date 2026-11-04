// tools/online-xss-check.js — a peer's name or colour must never run as HTML.
//
//   node tools/online-xss-check.js
//
// Two tabs share a Virtual PvP room over the local (BroadcastChannel) transport.
// Both pick names that are HTML payloads, and a third, forged "hello" carries a
// colour that tries to break out of the style attribute. The lobby on every tab
// must show the names as plain text, create no injected elements, and never
// execute the payloads.
const { chromium } = require('playwright');
const { serve } = require('./lib/static-server');

// Names are capped at 12 characters, so these stay short; the forged colour
// carries the executing payload (no length cap applied to it before the fix).
const NAME_A = '<img src=x>';
const NAME_B = '<i>x</i><b>';
const FORGED_NAME = '<b id=j>x</';
const FORGED_COLOR = '"><img src=x onerror="window.__xss=1">';

const fail = msg => { console.error('FAIL: ' + msg); process.exitCode = 1; };

async function openLobby(context, url) {
  const page = await context.newPage();
  page.on('pageerror', err => fail(`page error: ${err.message}`));
  await page.goto(url);
  await page.locator('#vpvpBtn').click({ timeout: 20000 });
  return page;
}

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext();
  // Local transport: rooms work between tabs of one browser, no Supabase needed.
  await context.addInitScript(() => localStorage.setItem('neon_vpvp_local', '1'));

  try {
    const a = await openLobby(context, server.url);
    await a.fill('#vpvpName', NAME_A);
    await a.click('#vpvpCreateBtn');
    await a.locator('#vpvpLobby').waitFor({ state: 'visible' });
    const code = (await a.locator('#vpvpRoomCode').textContent()).replace(/\D/g, '');

    const b = await openLobby(context, server.url);
    await b.fill('#vpvpName', NAME_B);
    await b.fill('#vpvpCode', code);
    await b.click('#vpvpJoinBtn');
    await b.locator('#vpvpLobby').waitFor({ state: 'visible' });

    // A forged presence message with a hostile colour, as a malicious peer would send.
    await b.evaluate(([code, name, color]) => {
      new BroadcastChannel('ncr-room-' + code).postMessage({
        type: 'hello', from: 'c_evil',
        payload: { meta: { name, color }, joinedAt: Date.now() + 5 },
      });
    }, [code, FORGED_NAME, FORGED_COLOR]);

    for (const [label, page] of [['host', a], ['guest', b]]) {
      await page.locator('#vpvpPlayers .vpvp-player').nth(2).waitFor({ timeout: 10000 });
      const r = await page.evaluate(() => ({
        xss: window.__xss,
        injected: document.querySelectorAll('#vpvpPlayers img, #vpvpPlayers i, #vpvpPlayers b').length,
        text: document.getElementById('vpvpPlayers').textContent,
        dots: [...document.querySelectorAll('#vpvpPlayers .vpvp-dot')].map(d => d.getAttribute('style')),
      }));
      if (r.xss) fail(`${label}: payload executed`);
      if (r.injected) fail(`${label}: ${r.injected} injected element(s) in the lobby`);
      if (!r.text.includes(NAME_A) || !r.text.includes(NAME_B)) fail(`${label}: names not shown as literal text: ${JSON.stringify(r.text)}`);
      if (r.dots.some(s => /onerror|<img/.test(s || ''))) fail(`${label}: hostile colour reached a style attribute`);
    }
    if (!process.exitCode) console.log('PASS: peer names and colours are rendered as text on both tabs');
  } catch (err) {
    fail(err.message);
  } finally {
    await browser.close();
    server.close();
  }
})();
