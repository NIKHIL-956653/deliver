// tools/lib/static-server.js — tiny static file server for the Playwright checks.
// Serves the project root on an ephemeral port so a test needs no server running.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

// The response headers Netlify adds in production (netlify.toml [headers.values]),
// so the checks run under the same Content-Security-Policy as the deployed site.
function productionHeaders() {
  const out = {};
  try {
    const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
    const block = toml.split('[headers.values]')[1] || '';
    for (const line of block.split('\n')) {
      const m = line.match(/^\s*([A-Za-z-]+)\s*=\s*"(.*)"\s*$/);
      if (m) out[m[1]] = m[2];
    }
  } catch {}
  delete out['Cache-Control'];
  return out;
}

function serve() {
  const headers = productionHeaders();
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { ...headers, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() });
  }));
}

module.exports = { serve };
