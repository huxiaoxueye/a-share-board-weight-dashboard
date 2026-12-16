// 模拟「浏览器禁用 fetch」的极端环境，验证 <script> 通道仍能取到数据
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
await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// 在页面脚本运行前禁用 fetch，模拟手机本地文件被限制跨域请求的情况
await page.evaluateOnNewDocument(() => {
  window.fetch = () => Promise.reject(new Error('fetch 已被禁用（模拟）'));
});
await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'load', timeout: 60000 });
await page.waitForSelector('#top10 article', { timeout: 45000 }).catch(() => {});
const info = await page.evaluate(() => ({
  cards: document.querySelectorAll('#top10 article').length,
  boardRows: document.querySelectorAll('#boards .brow').length,
  rankRows: document.querySelectorAll('#rank tbody tr').length,
  banners: document.getElementById('banners').innerText,
  dataTime: document.getElementById('chipTime').innerText,
  top1: document.querySelector('#top10 article')?.innerText.replace(/\s+/g, ' ').slice(0, 60),
}));
console.log('禁用 fetch 后：', JSON.stringify(info));
await browser.close();
