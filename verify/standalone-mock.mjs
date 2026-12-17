// 独立版页面 + Mock 同花顺服务联调验证（无真实 API Key 时使用）：
//   1) file:// 打开页面，未填 Key 时应出现 Key 输入栏与提示；
//   2) 在页面里填入 Mock Key 并保存，应能取数渲染出榜单与明细；
//   3) Key 无效时应弹出接口错误并保留页面可用。
// 前置：node verify/mock-hithink.mjs 4399 已启动；node standalone/build.mjs 已生成 HTML
// 用法：node verify/standalone-mock.mjs <html> <outDir> [mockBase]

import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2] ?? 'standalone/A股板块权重看板.html';
const outDir = process.argv[3] ?? '.';
const MOCK = process.argv[4] ?? 'http://127.0.0.1:4399';
const url = pathToFileURL(path.resolve(file)).href;

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars'],
});

async function newPage(viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith('https://fuyao.aicubes.cn')) {
      req.continue({ url: u.replace('https://fuyao.aicubes.cn', MOCK) }).catch(() => {});
    } else {
      req.continue().catch(() => {});
    }
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return { page, errors };
}

/* ---------- 1) 桌面：未填 Key → 填 Key → 渲染 ---------- */
const { page, errors } = await newPage({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => document.querySelector('#banners')?.innerText.includes('API Key'), { timeout: 10000 });
const before = await page.evaluate(() => ({
  keybar: getComputedStyle(document.getElementById('keybar')).display,
  banners: document.getElementById('banners').innerText.replace(/\s+/g, ' ').slice(0, 120),
  cards: document.querySelectorAll('#top10 article').length,
  stored: (() => { try { return localStorage.getItem('hithink_finance_api_key'); } catch (e) { return 'ERR ' + e.message; } })(),
}));
console.log('before-key', JSON.stringify(before));

await page.type('#keyInput', 'mock-key-123');
await page.click('#keySave');
await page.waitForSelector('#top10 article', { timeout: 15000 });
await page.waitForFunction(() => document.querySelectorAll('#boards .brow').length > 0 && document.querySelectorAll('#rank tbody tr').length > 0, { timeout: 10000 });
const after = await page.evaluate(() => ({
  keybar: getComputedStyle(document.getElementById('keybar')).display,
  cards: document.querySelectorAll('#top10 article').length,
  boardRows: document.querySelectorAll('#boards .brow').length,
  detailRows: document.querySelectorAll('#detail tbody tr').length,
  rankRows: document.querySelectorAll('#rank tbody tr').length,
  source: [...document.querySelectorAll('.chip')].map((c) => c.innerText.replace(/\s+/g, ' ')).find((t) => t.startsWith('源')) || '',
  top1: document.querySelector('#top10 article')?.innerText.replace(/\s+/g, ' ').slice(0, 110),
  rankHead: document.querySelector('#rank thead')?.innerText.replace(/\s+/g, ' '),
  detailHead: document.querySelector('#detail thead')?.innerText.replace(/\s+/g, ' '),
  board6: [...document.querySelectorAll('#boards .brow')][5]?.innerText.replace(/\s+/g, ' '),
  foot: document.getElementById('foot').innerText.replace(/\s+/g, ' ').slice(0, 120),
  stored: (() => { try { return localStorage.getItem('hithink_finance_api_key'); } catch (e) { return 'ERR ' + e.message; } })(),
  hasSt: /ST|停牌/.test(document.querySelector('#rank tbody')?.innerText || ''),
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
console.log('after-key', JSON.stringify(after));
await page.screenshot({ path: path.join(outDir, 'standalone-mock-desktop.png'), fullPage: true });
console.log('desktop-errors', errors.length ? errors.join(' | ') : 'none');
await page.close();

/* ---------- 2) 移动端视口 + 刷新后仍记住 Key ---------- */
const m = await newPage({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// 新页面（同一浏览器上下文共享 file:// 的 localStorage）：不应再要求填 Key
await m.page.goto(url, { waitUntil: 'load', timeout: 60000 });
await m.page.waitForSelector('#top10 article', { timeout: 15000 }).catch(() => {});
const mobile = await m.page.evaluate(() => ({
  keybar: getComputedStyle(document.getElementById('keybar')).display,
  cards: document.querySelectorAll('#top10 article').length,
  rankRows: document.querySelectorAll('#rank tbody tr').length,
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
  banners: document.getElementById('banners').innerText.replace(/\s+/g, ' ').slice(0, 100),
}));
console.log('mobile', JSON.stringify(mobile));
await m.page.screenshot({ path: path.join(outDir, 'standalone-mock-mobile.png') });
console.log('mobile-errors', m.errors.length ? m.errors.join(' | ') : 'none');
await m.page.close();

/* ---------- 3) 无效 Key：应显示接口错误且不崩 ---------- */
const bad = await newPage({ width: 1200, height: 800, deviceScaleFactor: 1 });
await bad.page.evaluateOnNewDocument(() => {
  try { localStorage.setItem('hithink_finance_api_key', 'wrong-key'); } catch {}
});
await bad.page.goto(url, { waitUntil: 'load', timeout: 60000 });
await bad.page.waitForFunction(() => document.getElementById('banners')?.innerText.includes('2003'), { timeout: 10000 }).catch(() => {});
const badInfo = await bad.page.evaluate(() => ({
  banners: document.getElementById('banners').innerText.replace(/\s+/g, ' ').slice(0, 160),
  cards: document.querySelectorAll('#top10 article').length,
}));
console.log('bad-key', JSON.stringify(badInfo));
await bad.page.close();

await browser.close();
