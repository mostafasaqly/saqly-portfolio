// Writes every object in objects.js to src/assets/images/objects/<name>.webp
//
//   npm install --no-save puppeteer-core
//   node tools/render-objects/render.mjs            all objects
//   node tools/render-objects/render.mjs contact    only the named ones
//
// Uses the Chrome that is installed. Set CHROME_PATH if it is somewhere else.
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '../..');
const outDir = join(root, 'src/assets/images/objects');
const require = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url);
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);

const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try {
    if (!path.startsWith(root)) throw new Error('outside the project');
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
  const only = process.argv.slice(2).join(',');
  const { port } = server.address();
  await page.goto(`http://127.0.0.1:${port}/tools/render-objects/index.html${only ? `?only=${only}` : ''}`);
  await page.waitForFunction('window.done', { timeout: 60_000 });
  await mkdir(outDir, { recursive: true });
  for (const [name, url] of Object.entries(await page.evaluate('window.rendered'))) {
    const data = Buffer.from(url.split(',')[1], 'base64');
    await writeFile(join(outDir, `${name}.webp`), data);
    console.log(name, `${(data.length / 1024).toFixed(1)} KB`);
  }
  if (process.env.SHEET) await page.setViewport({ width: 1500, height: 720 }), await page.screenshot({ path: process.env.SHEET, fullPage: true });
} finally {
  await browser.close();
  server.close();
}
