// 生成独立版内置数据：全部概念板块代码 + 各板块成分股代码。
// 用法：node gen-data.mjs            （输出 board-data.json）
// 说明：成分股名单会随板块调整变化，建议每隔一段时间重新生成一次。

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, Referer: 'https://gu.qq.com/' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, retries = 3) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: ac.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    if (i < retries) await sleep(500 * (i + 1));
  }
  throw new Error(`请求失败 ${url}：${lastErr?.message}`);
}

async function fetchBoards() {
  const all = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const url =
      'https://proxy.finance.qq.com/cgi/cgi-bin/rank/pt/getRank' +
      `?board_type=gn&sort_type=priceRatio&direct=down&offset=${offset}&count=${pageSize}`;
    const data = (await getJSON(url)).data;
    const list = data?.rank_list ?? [];
    all.push(...list.map((b) => ({ code: b.code, name: b.name })));
    if (list.length < pageSize || all.length >= (data?.total ?? 0)) break;
  }
  return all;
}

async function fetchConstituents(boardCode) {
  const pageSize = 200;
  const codes = [];
  let total = 0;
  for (let offset = 0; ; offset += pageSize) {
    const url =
      'https://proxy.finance.qq.com/cgi/cgi-bin/rank/hs/getBoardRankList' +
      `?board_code=${boardCode}&sort_type=priceRatio&direct=down&offset=${offset}&count=${pageSize}`;
    const data = (await getJSON(url)).data;
    const list = data?.rank_list ?? [];
    total = data?.total ?? list.length;
    codes.push(...list.map((s) => s.code));
    if (list.length < pageSize || codes.length >= total) break;
  }
  return { codes, total };
}

async function main() {
  const started = Date.now();
  const boards = await fetchBoards();
  console.log(`板块 ${boards.length} 个，开始抓取成分股…`);

  const result = [];
  const failed = [];
  const concurrency = 8;
  let done = 0;

  for (let i = 0; i < boards.length; i += concurrency) {
    const batch = boards.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map((b) => fetchConstituents(b.code)));
    settled.forEach((r, idx) => {
      const b = batch[idx];
      done += 1;
      if (r.status === 'fulfilled') {
        result.push({ c: b.code, n: b.name, s: r.value.codes });
      } else {
        failed.push({ code: b.code, name: b.name, error: r.reason?.message });
      }
    });
    if (done % 80 === 0 || done === boards.length) {
      console.log(`  进度 ${done}/${boards.length}`);
    }
    await sleep(60);
  }

  result.sort((a, b) => a.c.localeCompare(b.c));
  const payload = {
    generatedAt: new Date().toISOString(),
    boardCount: result.length,
    stockRefs: result.reduce((n, b) => n + b.s.length, 0),
    boards: result,
  };
  const file = path.join(__dirname, 'board-data.json');
  await fs.writeFile(file, JSON.stringify(payload), 'utf8');
  const size = (await fs.stat(file)).size;

  console.log(`完成：板块 ${result.length} 个，成分股引用 ${payload.stockRefs} 条，失败 ${failed.length} 个`);
  console.log(`文件 ${file}（${(size / 1024).toFixed(0)} KB），耗时 ${((Date.now() - started) / 1000).toFixed(0)}s`);
  if (failed.length) console.log('失败板块：', failed.slice(0, 10));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
