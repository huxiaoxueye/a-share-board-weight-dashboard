// 验证 file:// 页面能否直接 fetch qt.gtimg.cn（跨域头是否对 null 源生效）
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2];
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
page.on('console', (m) => console.log('[console]', m.text()));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'load' });
await page.waitForFunction('window.__done === true', { timeout: 20000 }).catch(() => {});
console.log(await page.evaluate(() => document.getElementById('out').textContent));
await browser.close();
