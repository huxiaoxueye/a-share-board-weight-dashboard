// 把内置数据与交易日历注入模板，生成单文件独立版 HTML。
// 用法：node build.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const raw = await fs.readFile(path.join(__dirname, 'board-data.json'), 'utf8').then(JSON.parse);
const calendar = JSON.parse(await fs.readFile(path.join(root, 'server', 'calendar.json'), 'utf8'));
const template = await fs.readFile(path.join(__dirname, 'template.html'), 'utf8');

// 压缩：所有视图共享一份股票字典，各板块只存股票在字典中的索引
const stockIndex = new Map();
const stocks = [];
const names = raw.stockNames ?? {};
const sets = {};
let stockRefs = 0;

for (const [key, set] of Object.entries(raw.sets ?? {})) {
  const boards = set.boards.map((b) => ({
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
  stockRefs += set.stockRefs ?? 0;
  sets[key] = { label: set.label ?? key, boardCount: boards.length, boards };
}

const payload = {
  source: raw.source || 'hithink',
  generatedAt: raw.generatedAt,
  stockCount: stocks.length,
  stocks,
  names: stocks.map((c) => names[c] ?? ''),
  sets,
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

console.log(
  `视图：${Object.entries(sets).map(([k, s]) => `${k} ${s.boardCount} 个板块`).join('，')}；` +
    `去重股票 ${stocks.length} 只，成分股引用 ${stockRefs} 条`,
);
console.log(`已生成 ${out}（${(size / 1024).toFixed(0)} KB）`);
