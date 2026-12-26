import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const requested = decodeURIComponent(url.pathname);
    let filePath = path.resolve(root, `.${requested}`);
    if (!filePath.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch (_) {
    res.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
let browser;
let exitCode = 0;

try {
  browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.stack || String(err)));
  await page.goto(`http://127.0.0.1:${port}/tests/test.html`);
  await page.waitForFunction(
    () => document.title === 'TESTS PASSED' || document.title === 'TESTS FAILED',
    null,
    { timeout: 30000 }
  );
  const output = await page.locator('#test-output').textContent();
  console.log(output);
  if ((await page.title()) !== 'TESTS PASSED' || pageErrors.length) {
    if (pageErrors.length) console.error(pageErrors.join('\n'));
    exitCode = 1;
  }
} catch (err) {
  console.error(err.stack || String(err));
  if (pageErrors.length) console.error(pageErrors.join('\n'));
  exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.close();
}

process.exitCode = exitCode;
