// tools/online-spoof-check.js — a peer can only start a match as host and only
// move for its own seat.
//
//   node tools/online-spoof-check.js
//
// Host (A) and guest (B) share a Virtual PvP room over the local transport.
// From B's tab a third, forged client ("c_evil") broadcasts a "start" and then
// a "move" for the host's seat. Neither may take effect. A legitimate start
// and a legitimate host move must still go through afterwards.
const { chromium } = require('playwright');
const { serve } = require('./lib/static-server');

const fail = msg => { console.error('FAIL: ' + msg); process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function openLobby(context, url) {
  const page = await context.newPage();
  page.on('pageerror', err => fail(`page error: ${err.message}`));
  await page.goto(url);
  await page.locator('#vpvpBtn').click({ timeout: 20000 });
  return page;
}

const inGame = page => page.evaluate(() => document.getElementById('gameView')?.classList.contains('active'));
const status = page => page.locator('#statusText').textContent();

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addInitScript(() => {
    localStorage.setItem('neon_vpvp_local', '1');
    // Classic DOM board so the legitimate move can be a plain click on a cell.
    localStorage.setItem('neon_renderer', 'classic');
    localStorage.setItem('neon_renderer_migrated', '1');
  });

  try {
    const a = await openLobby(context, server.url);
    await a.fill('#vpvpName', 'Host');
    await a.click('#vpvpCreateBtn');
    await a.locator('#vpvpLobby').waitFor({ state: 'visible' });
    const code = (await a.locator('#vpvpRoomCode').textContent()).replace(/\D/g, '');

    const b = await openLobby(context, server.url);
    await b.fill('#vpvpName', 'Guest');
    await b.fill('#vpvpCode', code);
    await b.click('#vpvpJoinBtn');
    await b.locator('#vpvpLobby').waitFor({ state: 'visible' });
    await a.locator('#vpvpPlayers .vpvp-player').nth(1).waitFor();
    await b.locator('#vpvpPlayers .vpvp-player').nth(1).waitFor();

    // The attacker learns the host's client id from the room's presence traffic,
    // exactly as a real peer could.
    const hostId = await b.evaluate(code => new Promise(res => {
      const bc = new BroadcastChannel('ncr-room-' + code);
      bc.onmessage = ({ data }) => { if (data.type === 'hello' && data.payload?.meta?.name === 'Host') { bc.close(); res(data.from); } };
    }), code);
    const forge = (type, payload) => b.evaluate(([code, type, payload]) => {
      new BroadcastChannel('ncr-room-' + code).postMessage({ type, payload, from: 'c_evil' });
    }, [code, type, payload]);

    // 1. Forged start from a non-host peer must be ignored.
    await forge('start', {
      order: [hostId, 'c_evil'],
      players: [{ name: 'Host', color: '#ff4757' }, { name: 'Evil', color: '#2ed573' }],
      rows: 6, cols: 6,
    });
    await sleep(1200);
    if (await inGame(a)) fail('forged start from a non-host peer started the match on the host tab');

    // 2. The real host starts the match.
    await a.click('#vpvpStartBtn');
    for (const [label, page] of [['host', a], ['guest', b]]) {
      await page.waitForFunction(() => document.getElementById('gameView')?.classList.contains('active'), null, { timeout: 10000 })
        .catch(() => fail(`${label}: legitimate start did not open the game`));
    }
    await sleep(500);
    const before = await status(a);
    if (!/^Host/.test(before)) fail(`expected the host's turn first, got ${JSON.stringify(before)}`);

    // 3. Forged move for the host's seat from a peer that does not own it.
    await forge('move', { seq: 1, slot: 0, x: 0, y: 0 });
    await sleep(1200);
    for (const [label, page] of [['host', a], ['guest', b]]) {
      const s = await status(page);
      if (s !== before) fail(`${label}: forged move for another seat was applied (status went from ${JSON.stringify(before)} to ${JSON.stringify(s)})`);
    }

    // 4. A legitimate host move still goes through and advances the turn everywhere.
    await a.locator('#board .cell').first().dispatchEvent('click');
    for (const [label, page] of [['host', a], ['guest', b]]) {
      await page.waitForFunction(() => /^Guest/.test(document.getElementById('statusText')?.textContent || ''), null, { timeout: 10000 })
        .catch(async () => fail(`${label}: legitimate host move did not advance the turn (status: ${JSON.stringify(await status(page))})`));
    }

    if (!process.exitCode) console.log('PASS: forged start and forged move ignored; legitimate start and move still work');
  } catch (err) {
    fail(err.message);
  } finally {
    await browser.close();
    server.close();
  }
})();
