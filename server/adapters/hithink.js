// 同花顺金融数据适配器（https://github.com/Hithink-Tech-Org/Financial-API）
// REST：GET https://fuyao.aicubes.cn/api/...，认证头 X-api-key
// 统一响应：{ code, message, request_id, data }，code === 0 表示成功
//
// 与腾讯版的关键区别：
//   - 需要 API Key：环境变量 HITHINK_FINANCE_API_KEY 或用户级凭据文件 credentials.env
//   - 概念板块是 886xxx.TI 形式；板块目录与成分股名单定期生成到 standalone/board-data.json
//   - 每轮刷新只发「板块快照 + 个股快照」两次批量请求，避开接口频率限制

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { CONFIG } from '../config.js';
import { bjParts, sleep } from '../time.js';

const num = (v, d = 0) => {
  if (v === null || v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

const normCode = (v) => String(v ?? '').trim().toUpperCase();

/* ---------- API Key ---------- */

/** 用户级凭据文件位置（按平台；参考同花顺官方文档「首次连接与凭据恢复」） */
export function credentialPaths() {
  const list = [];
  if (process.env.APPDATA) list.push(path.join(process.env.APPDATA, 'hithink-finance', 'credentials.env'));
  if (process.platform === 'darwin') {
    list.push(path.join(os.homedir(), 'Library', 'Application Support', 'hithink-finance', 'credentials.env'));
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  list.push(path.join(xdg, 'hithink-finance', 'credentials.env'));
  return [...new Set(list)];
}

/** 读取 API Key：环境变量优先，其次用户级凭据文件；读不到返回空字符串 */
export function readApiKey() {
  const fromEnv = String(process.env.HITHINK_FINANCE_API_KEY ?? '').trim();
  if (fromEnv) return fromEnv;
  for (const file of credentialPaths()) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      const m = text.match(/^\s*HITHINK_FINANCE_API_KEY\s*=\s*(.+?)\s*$/m);
      if (m && m[1]) return m[1].replace(/^['"]|['"]$/g, '').trim();
    } catch {
      // 文件不存在或不可读，继续找下一个位置
    }
  }
  return '';
}

/* ---------- HTTP ---------- */

function buildUrl(baseUrl, pathname, params) {
  const url = new URL(pathname, baseUrl);
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, String(v));
  }
  return url;
}

/** 可重试错误：4001 限流、5xxx 服务端异常、网络/超时/HTTP 5xx；1xxx/2xxx/3xxx 与 HTTP 4xx 不重试 */
function isRetryable(err) {
  if (!err) return false;
  if (err.retryable === false) return false;
  if (err.code === 4001) return true;
  if (err.code >= 5001 && err.code <= 5003) return true;
  if (err.code == null) return true; // 网络错误、超时、非 JSON 响应等
  return false;
}

/**
 * 调用同花顺 REST 接口并返回 data 字段。
 * 重试：限流（4001）按 3s → 9s → 27s 退避；其他可重试错误按 CONFIG.http.backoffMs。
 */
export async function hsGet(pathname, params = {}, options = {}) {
  const key = options.apiKey ?? readApiKey();
  if (!key) {
    throw new Error(
      '缺少同花顺 API Key：请设置环境变量 HITHINK_FINANCE_API_KEY，或写入用户级凭据文件 credentials.env' +
        `（${credentialPaths().join(' 或 ')}）`,
    );
  }
  const { timeoutMs, retries, backoffMs } = CONFIG.http;
  const url = buildUrl(options.baseUrl ?? CONFIG.hithink.baseUrl, pathname, params);
  const rateLimitWaits = CONFIG.http.rateLimitWaits ?? [3000, 9000, 27000];
  let lastErr;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'X-api-key': key, Accept: 'application/json', 'User-Agent': 'board-dashboard/1.0' },
        signal: ac.signal,
      });
      if (!res.ok) {
        const e = new Error(`同花顺接口 HTTP ${res.status}`);
        e.retryable = res.status === 429 || res.status >= 500;
        throw e;
      }
      const json = await res.json();
      if (json && json.code === 0) return json.data ?? {};
      const e = new Error(
        `同花顺接口错误 ${json?.code}：${json?.message ?? '未知错误'}（request_id ${json?.request_id ?? '-'}）`,
      );
      e.code = json?.code;
      throw e;
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err)) break;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) {
      const wait =
        lastErr?.code === 4001
          ? (rateLimitWaits[attempt] ?? rateLimitWaits[rateLimitWaits.length - 1])
          : (backoffMs[attempt] ?? backoffMs[backoffMs.length - 1]);
      await sleep(wait);
    }
  }
  throw lastErr;
}

/* ---------- 接口 ---------- */

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/** 同花顺概念板块目录（tag=cn_concept） */
export async function fetchConceptCatalog() {
  const data = await hsGet('/api/a-share-index/catalog/ths-index-list', { tag: 'cn_concept' });
  return (data.item ?? [])
    .map((it) => ({ code: normCode(it.thscode), name: String(it.name ?? '') }))
    .filter((b) => b.code);
}

/** 单个概念板块的当前成分股 */
export async function fetchConstituents(boardCode) {
  const data = await hsGet('/api/a-share-index/constituents/ths-stock-list', { thscode: boardCode });
  return (data.item ?? [])
    .map((it) => ({ code: normCode(it.thscode), name: String(it.name ?? '') }))
    .filter((s) => s.code);
}

/** 指数（板块）行情快照：按 thscodes 批量，返回 Map<thscode, item> */
export async function fetchIndexSnapshot(codes, { batch = CONFIG.hithink.indexBatch } = {}) {
  const out = new Map();
  for (const part of chunk(codes, batch)) {
    const data = await hsGet('/api/a-share-index/prices/snapshot', { thscodes: part.join(',') });
    for (const it of data.item ?? []) out.set(normCode(it.thscode), it);
  }
  return out;
}

/** A 股行情快照：按 thscodes 批量，返回 Map<thscode, item> */
export async function fetchStockSnapshot(codes, { batch = CONFIG.hithink.stockBatch } = {}) {
  const out = new Map();
  for (const part of chunk(codes, batch)) {
    const data = await hsGet('/api/a-share/prices/snapshot', { thscodes: part.join(',') });
    for (const it of data.item ?? []) out.set(normCode(it.thscode), it);
  }
  return out;
}

/** 上证指数快照的日期与时间（北京时间），用于交易日兜底校验 */
export async function fetchIndexStamp() {
  const data = await hsGet('/api/a-share-index/prices/snapshot', { thscodes: '000001.SH' });
  const ts = Number(data?.timestamp);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const parts = bjParts(new Date(ts));
  return { date: parts.date, time: parts.iso.slice(11, 19) };
}

/* ---------- 板块名单（内置数据） ---------- */

let listCache = null;

/**
 * 读取板块与成分股名单（standalone/gen-data.mjs 生成，或 BOARD_LIST_FILE 指定）。
 * 名单为多视图结构：sets = { concept: { boards }, industry: {...}, subindustry: {...} }，
 * stockNames 为所有视图共享的代码→名称表。
 */
export function loadBoardList({ refresh = false } = {}) {
  if (listCache && !refresh) return listCache;
  const file = CONFIG.hithink.listFile;
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`读取板块名单失败（${file}）：${err.message}。请先运行 node standalone/gen-data.mjs 生成`);
  }
  const names = raw.stockNames ?? {};
  // 只保留沪深京 A 股代码：同花顺部分概念成分混有新三板（.NQ 等），A 股快照接口遇到会整批报 1002
  const isAShare = (code) => /^\d{6}\.(SH|SZ|BJ)$/.test(code);
  const rawSets = raw.sets && typeof raw.sets === 'object' ? raw.sets : {};
  const sets = {};
  for (const view of CONFIG.views) {
    const src = rawSets[view.key];
    if (!src || !Array.isArray(src.boards) || !src.boards.length) continue;
    const boards = src.boards.map((b) => ({
      code: normCode(b.c),
      name: String(b.n ?? ''),
      stocks: (b.s ?? [])
        .map((c) => normCode(c))
        .filter(isAShare)
        .map((code) => ({ code, name: String(names[code] ?? '') })),
    }));
    if (boards.some((b) => !/^\d{6}\.TI$/.test(b.code))) {
      throw new Error(
        `板块名单不是同花顺指数格式（${file} / ${view.key}）。请设置 HITHINK_FINANCE_API_KEY 后运行 node standalone/gen-data.mjs 重新生成`,
      );
    }
    sets[view.key] = { key: view.key, label: view.label, boards, byCode: new Map(boards.map((b) => [b.code, b])) };
  }
  if (!Object.keys(sets).length) {
    throw new Error(
      `板块名单为空或为旧版单视图格式（${file}）。请设置 HITHINK_FINANCE_API_KEY 后运行 node standalone/gen-data.mjs 重新生成`,
    );
  }
  listCache = { generatedAt: raw.generatedAt ?? '', sets };
  return listCache;
}

export function resetBoardListCache() {
  listCache = null;
}

/* ---------- 字段映射 ---------- */

/** 同花顺指数快照 → 统一 Board */
export function mapBoard(raw, rank = 0) {
  return {
    rank,
    code: normCode(raw.thscode ?? raw.code),
    name: String(raw.name ?? ''),
    zdf: num(raw.price_change_ratio_pct),
    zd: num(raw.price_change),
    index: num(raw.last_price),
    up: 0,
    down: 0,
    flat: 0,
    upDown: null,
    turnover: num(raw.turnover),
    leader: null,
    stockCount: 0,
    dropped: [],
    stocks: [],
  };
}

/** 同花顺 A 股快照 → 统一 Stock（快照不含中文名，名称由板块名单补上） */
export function mapStock(raw, rank = 0) {
  return {
    rank,
    code: normCode(raw.thscode ?? raw.code),
    name: String(raw.name ?? ''),
    price: num(raw.last_price),
    zdf: num(raw.price_change_ratio_pct),
    zd: num(raw.price_change),
    volume: num(raw.volume),
    turnover: num(raw.turnover),
  };
}

/**
 * 返回剔除原因；不剔除返回 null。
 * 同花顺快照对停牌、未上市、以及集合竞价尚无委托的股票都返回 last_price: null，
 * 无法进一步区分，统一记为「无报价」。
 */
export function exclusionReason(stock, filter = CONFIG.filter) {
  if (filter.excludeST && /ST/i.test(stock.name)) return 'ST';
  if (filter.excludeSuspended && !(stock.price > 0)) return '无报价';
  return null;
}

/* ---------- 一轮采集 ---------- */

/**
 * 对所有视图（概念 / 行业 / 细分行业）分别取板块涨幅前 N、每板块成分股涨幅前 10。
 * 请求节省：所有视图的板块指数合并成若干批；所有视图前 N 板块的成分股并集再合并成若干批。
 * 返回 { sets: { [key]: { label, total, boards } } }。
 */
export async function collect(config = CONFIG) {
  const list = loadBoardList();
  const viewDefs = config.views?.length ? config.views : CONFIG.views;
  const keys = viewDefs.map((v) => v.key).filter((k) => list.sets[k]);
  if (!keys.length) throw new Error('板块名单中没有任何可用视图');
  const { topN, topStocks, blacklist } = config.board;

  // 1) 所有视图的板块指数快照（合并批量）
  const allBoardCodes = [...new Set(keys.flatMap((k) => list.sets[k].boards.map((b) => b.code)))];
  const boardSnap = await fetchIndexSnapshot(allBoardCodes);

  // 2) 每个视图内排序取前 N
  const picked = {};
  for (const k of keys) {
    const set = list.sets[k];
    const boards = [];
    for (const b of set.boards) {
      const q = boardSnap.get(b.code);
      if (!q) continue;
      if (blacklist.includes(b.name)) continue;
      boards.push(mapBoard({ ...q, name: b.name }, 0));
    }
    if (!boards.length) throw new Error(`未取到板块行情（${set.label}）`);
    boards.sort((a, b) => b.zdf - a.zdf);
    const top = boards.slice(0, topN);
    top.forEach((b, i) => {
      b.rank = i + 1;
    });
    picked[k] = { label: set.label, total: set.boards.length, top, byCode: set.byCode };
  }

  // 3) 所有视图前 N 板块的成分股并集，一次批量取快照
  const codes = [
    ...new Set(
      keys.flatMap((k) => picked[k].top.flatMap((b) => picked[k].byCode.get(b.code).stocks.map((s) => s.code))),
    ),
  ];
  const stockSnap = await fetchStockSnapshot(codes);

  // 4) 每个视图、每个板块内剔除 ST/无报价，按涨幅降序取前 topStocks 并统计涨跌家数
  const sets = {};
  for (const k of keys) {
    const { label, total, top, byCode } = picked[k];
    for (const b of top) {
      const src = byCode.get(b.code).stocks;
      const kept = [];
      const dropped = [];
      let up = 0;
      let down = 0;
      let flat = 0;
      for (const s of src) {
        const q = stockSnap.get(s.code);
        if (!q) continue;
        const stock = mapStock({ ...q, name: s.name }, 0);
        if (stock.zdf > 0) up += 1;
        else if (stock.zdf < 0) down += 1;
        else flat += 1;
        const reason = exclusionReason(stock, config.filter);
        if (reason) dropped.push({ code: stock.code, name: stock.name, reason });
        else kept.push(stock);
      }
      kept.sort((x, y) => y.zdf - x.zdf);
      b.stocks = kept.slice(0, topStocks).map((s, idx) => ({ ...s, rank: idx + 1 }));
      b.stockCount = src.length;
      b.up = up;
      b.down = down;
      b.flat = flat;
      b.upDown = `${up}/${down}`;
      b.dropped = dropped;
      b.leader = b.stocks[0]
        ? { code: b.stocks[0].code, name: b.stocks[0].name, zdf: b.stocks[0].zdf }
        : null;
    }
    sets[k] = { label, total, boards: top };
  }

  return { sets };
}
