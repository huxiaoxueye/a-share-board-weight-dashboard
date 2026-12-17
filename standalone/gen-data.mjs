// 生成独立版与后端共用的板块名单：同花顺概念板块 + 行业板块（881xxx）+ 细分行业（884xxx）。
// 用法：node gen-data.mjs            （输出 board-data.json）
// 数据源：同花顺金融数据服务 https://github.com/Hithink-Tech-Org/Financial-API
// 需要 API Key：环境变量 HITHINK_FINANCE_API_KEY，或用户级凭据文件 credentials.env
//   Windows  %APPDATA%\hithink-finance\credentials.env
//   macOS    ~/Library/Application Support/hithink-finance/credentials.env
//   Linux    ${XDG_CONFIG_HOME:-~/.config}/hithink-finance/credentials.env

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HITHINK_BASE_URL || 'https://fuyao.aicubes.cn';

function credentialPaths() {
  const list = [];
  if (process.env.APPDATA) list.push(path.join(process.env.APPDATA, 'hithink-finance', 'credentials.env'));
  if (process.platform === 'darwin') {
    list.push(path.join(os.homedir(), 'Library', 'Application Support', 'hithink-finance', 'credentials.env'));
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  list.push(path.join(xdg, 'hithink-finance', 'credentials.env'));
  return [...new Set(list)];
}

function readApiKey() {
  const fromEnv = String(process.env.HITHINK_FINANCE_API_KEY ?? '').trim();
  if (fromEnv) return fromEnv;
  for (const file of credentialPaths()) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      const m = text.match(/^\s*HITHINK_FINANCE_API_KEY\s*=\s*(.+?)\s*$/m);
      if (m && m[1]) return m[1].replace(/^['"]|['"]$/g, '').trim();
    } catch {
      // 继续找下一个位置
    }
  }
  return '';
}

const API_KEY = readApiKey();
if (!API_KEY) {
  console.error('缺少同花顺 API Key：请设置环境变量 HITHINK_FINANCE_API_KEY，或写入凭据文件：');
  for (const p of credentialPaths()) console.error('  ' + p);
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function requestOnce(url) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: { 'X-api-key': API_KEY, Accept: 'application/json', 'User-Agent': 'board-dashboard-gen-data/1.0' },
      signal: ac.signal,
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.retryable = res.status === 429 || res.status >= 500;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 调用接口并返回 data；限流（4001）按 3s → 9s → 27s → 45s 退避重试，1xxx/2xxx/3xxx 不重试 */
async function getData(pathname, params = {}) {
  const url = new URL(pathname, BASE);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const waits = [3000, 9000, 27000, 45000];
  let lastErr;
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    try {
      const json = await requestOnce(url);
      if (json && json.code === 0) return json.data ?? {};
      const err = new Error(`同花顺接口错误 ${json?.code}：${json?.message ?? ''}`);
      err.code = json?.code;
      err.retryable = json?.code === 4001 || (json?.code >= 5001 && json?.code <= 5003);
      throw err;
    } catch (err) {
      lastErr = err;
      if (err?.retryable === false) break;
      if (err?.code != null && err?.retryable !== true) break;
    }
    if (attempt < waits.length) {
      await sleep(lastErr?.code === 4001 ? waits[attempt] : 1000 * (attempt + 1));
    }
  }
  throw lastErr;
}

async function fetchCatalog(tag) {
  const data = await getData('/api/a-share-index/catalog/ths-index-list', { tag });
  return (data.item ?? [])
    .map((it) => ({ code: String(it.thscode ?? '').trim().toUpperCase(), name: String(it.name ?? '') }))
    .filter((b) => b.code);
}

async function fetchConstituents(boardCode) {
  const data = await getData('/api/a-share-index/constituents/ths-stock-list', { thscode: boardCode });
  return (data.item ?? [])
    .map((it) => ({ code: String(it.thscode ?? '').trim().toUpperCase(), name: String(it.name ?? '') }))
    // 只保留沪深京 A 股：部分概念成分混有新三板代码（如 834683.NQ），A 股快照接口遇到会整批报 1002
    .filter((s) => /^\d{6}\.(SH|SZ|BJ)$/.test(s.code));
}

async function fetchBoardsForSet(key, defs, stockNames) {
  const result = [];
  const failed = [];
  let done = 0;

  async function handle(b) {
    try {
      const stocks = await fetchConstituents(b.code);
      for (const s of stocks) if (s.name) stockNames[s.code] = s.name;
      result.push({ c: b.code, n: b.name, s: stocks.map((s) => s.code) });
    } catch (err) {
      failed.push({ code: b.code, name: b.name, error: err?.message });
    }
    done += 1;
    if (done % 50 === 0 || done === defs.length) console.log(`  [${key}] 进度 ${done}/${defs.length}`);
  }

  // 少量并发，配合 4001 退避重试，避开接口频率限制
  const concurrency = 3;
  for (let i = 0; i < defs.length; i += concurrency) {
    await Promise.all(defs.slice(i, i + concurrency).map(handle));
    await sleep(150);
  }

  result.sort((a, b) => a.c.localeCompare(b.c));
  return { result, failed };
}

async function main() {
  const started = Date.now();
  const concept = await fetchCatalog('cn_concept');
  const industryAll = await fetchCatalog('industry');
  const industry = industryAll.filter((b) => b.code.startsWith('881'));   // 90 个主要行业
  const subindustry = industryAll.filter((b) => !b.code.startsWith('881')); // 230 个细分行业（884xxx）
  console.log(`同花顺目录：概念 ${concept.length} 个，行业 ${industry.length} 个，细分行业 ${subindustry.length} 个`);

  const stockNames = {};
  const sets = {};
  for (const [key, label, defs] of [
    ['concept', '概念板块', concept],
    ['industry', '行业板块', industry],
    ['subindustry', '细分行业', subindustry],
  ]) {
    console.log(`抓取${label}（${defs.length} 个）成分股…`);
    const { result, failed } = await fetchBoardsForSet(key, defs, stockNames);
    const stockRefs = result.reduce((n, b) => n + b.s.length, 0);
    sets[key] = { label, boardCount: result.length, stockRefs, boards: result };
    console.log(`  ${label}：板块 ${result.length} 个，成分股引用 ${stockRefs} 条，失败 ${failed.length} 个`);
    if (failed.length) {
      console.log('  失败板块：', failed.slice(0, 10));
      process.exitCode = 2;
    }
  }

  const payload = {
    source: 'hithink',
    generatedAt: new Date().toISOString(),
    stockNames,
    sets,
  };
  const file = path.join(__dirname, 'board-data.json');
  await fsp.writeFile(file, JSON.stringify(payload), 'utf8');
  const size = (await fsp.stat(file)).size;

  console.log(
    `完成：股票名称 ${Object.keys(stockNames).length} 个，` +
      Object.entries(sets).map(([k, s]) => `${s.label} ${s.boardCount} 个/${s.stockRefs} 条`).join('，'),
  );
  console.log(`文件 ${file}（${(size / 1024).toFixed(0)} KB），耗时 ${((Date.now() - started) / 1000).toFixed(0)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
