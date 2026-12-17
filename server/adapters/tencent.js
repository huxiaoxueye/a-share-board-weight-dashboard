// 腾讯财经适配器：把腾讯接口字段映射为统一内部模型。
// 腾讯接口无 CORS 头、不支持 JSONP，只能服务端调用。

import { CONFIG } from '../config.js';
import { sleep } from '../time.js';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  Referer: 'https://gu.qq.com/',
  Accept: 'application/json, text/plain, */*',
};

const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

async function fetchWithRetry(url, { as = 'json' } = {}) {
  const { timeoutMs, retries, backoffMs } = CONFIG.http;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: ac.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return as === 'text' ? await res.text() : await res.json();
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) {
      await sleep(backoffMs[attempt] ?? backoffMs[backoffMs.length - 1]);
    }
  }
  throw new Error(`请求失败 ${url}：${lastErr?.message ?? '未知错误'}`);
}

/** 腾讯板块 → 统一 Board */
export function mapBoard(raw, rank) {
  return {
    rank,
    code: String(raw.code ?? ''),
    name: String(raw.name ?? ''),
    zdf: num(raw.zdf),
    zd: num(raw.zd),
    index: num(raw.zxj),
    upDown: raw.zgb ? String(raw.zgb) : null,
    hsl: num(raw.hsl),
    turnover: num(raw.turnover),
    zsz: num(raw.zsz),
    leader: raw.lzg
      ? { code: String(raw.lzg.code), name: String(raw.lzg.name), zdf: num(raw.lzg.zdf) }
      : null,
    stockCount: 0,
    dropped: [],
    stocks: [],
  };
}

/** 腾讯个股 → 统一 Stock */
export function mapStock(raw, rank = 0) {
  return {
    rank,
    code: String(raw.code ?? ''),
    name: String(raw.name ?? ''),
    price: num(raw.zxj),
    zdf: num(raw.zdf),
    zd: num(raw.zd),
    zf: num(raw.zf),
    hsl: num(raw.hsl),
    lb: num(raw.lb),
    ltsz: num(raw.ltsz),
    zsz: num(raw.zsz),
    pe: num(raw.pe_ttm),
    volume: num(raw.volume),
    turnover: num(raw.turnover),
    state: String(raw.state ?? '').trim(),
  };
}

/** 返回剔除原因；不剔除返回 null */
export function exclusionReason(stock, filter = CONFIG.filter) {
  if (filter.excludeST && /ST/i.test(stock.name)) return 'ST';
  if (filter.excludeSuspended && (stock.state !== '' || stock.volume <= 0)) return '停牌';
  return null;
}

/** 涨幅前 N 个板块（已按涨幅降序） */
export async function fetchBoards(config = CONFIG) {
  const { type, topN, blacklist } = config.board;
  const count = topN + blacklist.length;
  const url =
    'https://proxy.finance.qq.com/cgi/cgi-bin/rank/pt/getRank' +
    `?board_type=${type}&sort_type=priceRatio&direct=down&offset=0&count=${count}`;
  const json = await fetchWithRetry(url);
  const list = json?.data?.rank_list ?? [];
  if (!list.length) throw new Error('板块排行为空');
  const kept = list.filter((b) => !blacklist.includes(String(b.name)));
  return { total: num(json?.data?.total, list.length), raw: kept.slice(0, topN) };
}

/** 某板块成分股：抓 fetchStocks 只，剔除 ST/停牌后取前 topStocks */
export async function fetchBoardStocks(boardCode, config = CONFIG) {
  const { fetchStocks, topStocks } = config.board;
  const url =
    'https://proxy.finance.qq.com/cgi/cgi-bin/rank/hs/getBoardRankList' +
    `?board_code=${boardCode}&sort_type=priceRatio&direct=down&offset=0&count=${fetchStocks}`;
  const json = await fetchWithRetry(url);
  const raw = json?.data?.rank_list ?? [];
  const kept = [];
  const dropped = [];
  for (const r of raw) {
    const s = mapStock(r);
    const reason = exclusionReason(s, config.filter);
    if (reason) dropped.push({ code: s.code, name: s.name, reason });
    else kept.push(s);
  }
  const stocks = kept.slice(0, topStocks).map((s, i) => ({ ...s, rank: i + 1 }));
  return { stocks, total: num(json?.data?.total, raw.length), dropped };
}

/** 取涨幅前 N 个板块及各自成分股，返回统一 Board 列表 */
export async function collect(config = CONFIG) {
  const { total, raw } = await fetchBoards(config);
  const boards = raw.map((b, i) => mapBoard(b, i + 1));

  const results = await Promise.allSettled(boards.map((b) => fetchBoardStocks(b.code, config)));
  const failed = results
    .map((r, i) => (r.status === 'rejected' ? `${boards[i].name}：${r.reason?.message}` : null))
    .filter(Boolean);
  if (failed.length) throw new Error(`成分股抓取失败 → ${failed.join('；')}`);

  results.forEach((r, i) => {
    const { stocks, total: stockCount, dropped } = r.value;
    boards[i].stocks = stocks;
    boards[i].stockCount = stockCount;
    boards[i].dropped = dropped;
  });
  // 与同花顺适配器统一为多视图结构（腾讯仅概念一个视图）
  return { sets: { concept: { label: '概念板块', total, boards } } };
}

/** 上证指数快照的日期与时间，用于交易日兜底校验 */
export async function fetchIndexStamp() {
  const text = await fetchWithRetry('https://qt.gtimg.cn/q=sh000001', { as: 'text' });
  const m = text.match(/(\d{4}-\d{2}-\d{2}),(\d{2}:\d{2}:\d{2})/);
  return m ? { date: m[1], time: m[2] } : null;
}
