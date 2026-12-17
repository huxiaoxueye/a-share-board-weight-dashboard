// 把内置数据与交易日历注入模板，生成单文件独立版 HTML。
// 用法：node build.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const raw = JSON.parse(await fs.readFile(path.join(__dirname, 'board-data.json'), 'utf8'));
const calendar = JSON.parse(await fs.readFile(path.join(root, 'server', 'calendar.json'), 'utf8'));
const template = await fs.readFile(path.join(__dirname, 'template.html'), 'utf8');

// 压缩：股票代码去重成字典，板块内只存索引
const stockIndex = new Map();
const stocks = [];
const boards = raw.boards.map((b) => ({
  c: b.c,
  n: b.n,
  i: b.s.map((code) => {
    let k = stockIndex.get(code);
    if (k === undefined) {
      k = stocks.length;
      stocks.push(code);
      stockIndex.set(code, k);
    }
    return k;
  }),
}));

const payload = {
  source: raw.source || 'hithink',
  generatedAt: raw.generatedAt,
  boardCount: boards.length,
  stockCount: stocks.length,
  stocks,
  names: stocks.map((c) => raw.stockNames?.[c] ?? ''),
  boards,
};

const html = template
  .replace('/*__BOARD_DATA__*/null', JSON.stringify(payload))
  .replace('/*__CALENDAR__*/null', JSON.stringify(calendar));

if (html.includes('/*__BOARD_DATA__*/') || html.includes('/*__CALENDAR__*/')) {
  throw new Error('模板占位符未替换');
}

const out = path.join(__dirname, 'A股板块权重看板.html');
await fs.writeFile(out, html, 'utf8');
const size = (await fs.stat(out)).size;

console.log(`板块 ${boards.length} 个，去重股票 ${stocks.length} 只，成分股引用 ${raw.stockRefs} 条`);
console.log(`已生成 ${out}（${(size / 1024).toFixed(0)} KB）`);
