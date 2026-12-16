// 验证线上部署地址能否正常取数渲染
import puppeteer from 'puppeteer-core';

const url = process.argv[2];
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForSelector('#top10 article', { timeout: 45000 }).catch(() => {});
const info = await page.evaluate(() => ({
  cards: document.querySelectorAll('#top10 article').length,
  boardRows: document.querySelectorAll('#boards .brow').length,
  rankRows: document.querySelectorAll('#rank tbody tr').length,
  banners: document.getElementById('banners').innerText,
  session: document.getElementById('chipSession').innerText,
  dataTime: document.getElementById('chipTime').innerText,
  top1: document.querySelector('#top10 article')?.innerText.replace(/\s+/g, ' ').slice(0, 70),
}));
console.log(JSON.stringify(info), errors.length ? 'ERRORS: ' + errors.join(' | ') : '无报错');
await browser.close();
