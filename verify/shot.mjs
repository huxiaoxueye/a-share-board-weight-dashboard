// 视口验证脚本：用本机 Edge 以真实设备视口打开页面并整页截图。
// 用法：node shot.mjs <url> <输出目录>
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:3210/';
const outDir = process.argv[3] ?? '.';

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars'],
});

const targets = [
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile', width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

for (const t of targets) {
  const page = await browser.newPage();
  await page.setViewport(t);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForSelector('#sec-top article', { timeout: 15000 });
  const file = path.join(outDir, `live-${t.name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  const info = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    cards: document.querySelectorAll('#sec-top article').length,
    rows: document.querySelectorAll('#sec-all tbody tr').length,
    session: document.querySelector('header')?.innerText.replace(/\s+/g, ' ').slice(0, 120),
  }));
  console.log(t.name, JSON.stringify(info));
  await page.close();
}

await browser.close();
