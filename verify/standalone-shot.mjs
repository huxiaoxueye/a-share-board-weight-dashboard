// 独立版单文件页面验证：file:// 打开，检查渲染、跨域取数、横向溢出，并截图
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2];
const outDir = process.argv[3] ?? '.';
const url = pathToFileURL(path.resolve(file)).href;

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars'],
});

for (const t of [
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
]) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport(t);
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('#top10 article', { timeout: 45000 }).catch(() => {});
  const info = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    cards: document.querySelectorAll('#top10 article').length,
    boardRows: document.querySelectorAll('#boards .brow').length,
    rankRows: document.querySelectorAll('#rank tbody tr').length,
    banners: document.getElementById('banners').innerText,
    session: document.getElementById('chipSession').innerText,
    dataTime: document.getElementById('chipTime').innerText,
    top1: document.querySelector('#top10 article')?.innerText.replace(/\s+/g, ' ').slice(0, 90),
  }));
  console.log(t.name, JSON.stringify(info), errors.length ? 'ERRORS: ' + errors.join(' | ') : '');
  if (t.name === 'desktop') {
    // 单独验证 <script> 取数通道（手机端主要依赖它）
    const viaScript = await page.evaluate(async () => {
      const m = await fetchQtByScript(['bkqt02020003', 'sz000564']);
      return [...m.entries()].map(([k, v]) => `${k}: ${v[1]} ${v[8] ?? v[32] ?? ''}`);
    });
    console.log('script 通道:', viaScript.join(' | '));
    await page.screenshot({ path: path.join(outDir, 'standalone-desktop.png'), fullPage: true });
  } else {
    await page.screenshot({ path: path.join(outDir, 'standalone-mobile.png') });
  }
  await page.close();
}

await browser.close();
