// 移动端横向溢出诊断：列出右边界超出视口的元素
import puppeteer from 'puppeteer-core';

const url = process.argv[2] ?? 'http://127.0.0.1:3210/';
const width = Number(process.argv[3] ?? 375);

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
await page.setViewport({ width, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForSelector('#sec-top article', { timeout: 15000 });

const offenders = await page.evaluate((vw) => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > vw + 1) {
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().slice(0, 60),
        id: el.id,
        right: Math.round(r.right),
        width: Math.round(r.width),
        depth: (() => { let d = 0, n = el; while (n.parentElement) { d++; n = n.parentElement; } return d; })(),
      });
    }
  }
  return out.sort((a, b) => a.depth - b.depth).slice(0, 25);
}, width);

console.log(JSON.stringify(offenders, null, 1));
await browser.close();
