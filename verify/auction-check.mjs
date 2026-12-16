// 集合竞价时段（09:15–09:25）每分钟刷新核验：file:// 打开独立版，定时采样页面上的时段标签、数据时间与榜单
// 用法：node auction-check.mjs <html 路径> [截止时间 HH:mm:ss，默认 09:26:30]
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2];
const stopAt = process.argv[3] ?? '09:26:30';
if (!file) { console.error('缺少 html 路径'); process.exit(2); }
const url = pathToFileURL(path.resolve(file)).href;

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const now = new Date();
const [hh, mm, ss] = stopAt.split(':').map(Number);
const deadline = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, ss).getTime();

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars'],
});

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
console.log(`[${fmt(new Date())}] 已打开 ${url}`);

const read = () => page.evaluate(() => ({
  session: document.getElementById('chipSession').innerText.replace(/\s+/g, ' '),
  date: document.getElementById('chipDate').textContent,
  dataTime: document.getElementById('chipTime').textContent,
  next: document.getElementById('chipNext').textContent,
  cards: document.querySelectorAll('#top10 article').length,
  boardRows: document.querySelectorAll('#boards .brow').length,
  rankRows: document.querySelectorAll('#rank tbody tr').length,
  top3: Array.from(document.querySelectorAll('#rank tbody tr')).slice(0, 3)
    .map((tr) => tr.innerText.replace(/\s+/g, ' ').slice(0, 70)),
  banners: document.getElementById('banners').innerText.replace(/\s+/g, ' ').slice(0, 120),
}));

let last = '';
let lastErrCount = 0;
while (Date.now() < deadline) {
  const s = await read();
  const changed = s.dataTime !== last;
  last = s.dataTime;
  const line = `[${fmt(new Date())}]${changed ? ' *数据时间变化*' : ''} 时段=${s.session} 交易日=${s.date} 数据时间=${s.dataTime} 下次=${s.next} 卡片=${s.cards} 板块=${s.boardRows} 榜单=${s.rankRows}`;
  console.log(line);
  if (changed) {
    console.log('    榜单前3: ' + s.top3.join(' | '));
    if (s.banners) console.log('    提示: ' + s.banners);
  }
  if (errors.length !== lastErrCount) {
    lastErrCount = errors.length;
    console.log('    报错: ' + errors.slice(-3).join(' ; '));
  }
  await new Promise((r) => setTimeout(r, 5000));
}

console.log(`[${fmt(new Date())}] 采样结束，累计报错 ${errors.length} 条`);
if (errors.length) console.log('全部报错: ' + errors.join(' | '));
await browser.close();
