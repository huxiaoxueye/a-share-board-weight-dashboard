// 移动端分段截图：便于逐段检查布局
import puppeteer from 'puppeteer-core';
import path from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:3210/';
const outDir = process.argv[3] ?? '.';

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForSelector('#sec-top article', { timeout: 15000 });

const shots = [
  ['top', '#sec-top'],
  ['boards', '#sec-boards'],
  ['detail', '#sec-detail'],
  ['all', '#sec-all'],
];

for (const [name, sel] of shots) {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (el) el.scrollIntoView({ block: 'start' });
  }, sel);
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(outDir, `m-${name}.png`) });
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  console.log(name, JSON.stringify(overflow));
}

await browser.close();
