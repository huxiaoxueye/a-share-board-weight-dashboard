// 本地 Mock 同花顺金融数据服务，用于在无真实 API Key 时演练完整链路：
//   gen-data.mjs → build.mjs → server/once.js → 独立版页面渲染
// 用法：node verify/mock-hithink.mjs [port]     默认 4399，Mock Key 为 mock-key-123
// 仅用于验证，不属于线上代码。

import http from 'node:http';

const PORT = Number(process.argv[2] || process.env.MOCK_PORT || 4399);
const MOCK_KEY = 'mock-key-123';

/* ---------- 确定性测试数据 ---------- */

const BOARD_COUNT = 60;
const STOCK_COUNT = 220; // 600000..600109.SH / 000001..000110.SZ
const BOARD_NAMES = [
  '白酒概念', '新能源车', '人工智能', '半导体', '数据要素', '低空经济', '固态电池', '算力租赁',
  '机器人概念', '光伏概念', '创新药', '军工电子', '消费电子', '储能', '稀土永磁', '跨境电商',
  '央企改革', '华为概念', '芯片概念', '液冷服务器',
];

const stocks = [];
for (let k = 0; k < STOCK_COUNT; k++) {
  const ticker = k < 110 ? String(600000 + k) : String(k - 110 + 1).padStart(6, '0');
  const suffix = k < 110 ? 'SH' : 'SZ';
  let name = `样本股${k}`;
  if (k === 5) name = '*ST样本';
  if (k === 6) name = 'ST样本B';
  const zdf = Number((((k * 53) % 1800) / 100 - 4.5).toFixed(4));
  const suspendedNull = k === 7; // 停牌：last_price 为 null
  const suspendedZero = k === 8; // 停牌：last_price 为 0
  stocks.push({
    k,
    code: `${ticker}.${suffix}`,
    ticker,
    name,
    zdf,
    price: suspendedNull || suspendedZero ? (suspendedZero ? 0 : null) : Number((10 + (k % 50) + zdf * 0.1).toFixed(2)),
    volume: 100000 + k * 1000,
    turnover: 10000000 + k * 123456,
  });
}
const stockByCode = new Map(stocks.map((s) => [s.code, s]));

/** 每个板块成分股：步长 7 从循环池取 38 只（886055.TI 只取 6 只，用于验证「不足 10 只如实显示」） */
function constituentsOf(i) {
  const code = boardCode(i);
  const count = code === '886055.TI' ? 6 : 38;
  const start = (i * 11) % STOCK_COUNT;
  const out = [];
  for (let j = 0; j < count; j++) out.push(stocks[(start + j * 7) % STOCK_COUNT]);
  return out;
}

function boardCode(i) {
  return `886${String(i + 1).padStart(3, '0')}.TI`;
}

const boards = [];
for (let i = 0; i < BOARD_COUNT; i++) {
  // 最后 10 个板块（886051..886060）涨幅 6.3%..9.9%，稳居前 10
  const zdf = i >= BOARD_COUNT - 10 ? Number((9.9 - (BOARD_COUNT - 1 - i) * 0.4).toFixed(2)) : Number((((i * 37) % 400) / 100 - 2).toFixed(2));
  boards.push({
    i,
    thscode: boardCode(i),
    ticker: boardCode(i).slice(0, 6),
    name: BOARD_NAMES[i % BOARD_NAMES.length] + (i >= BOARD_NAMES.length ? `·${Math.floor(i / BOARD_NAMES.length) + 1}` : ''),
    zdf,
    price: Number((1000 + i * 10 + zdf * 5).toFixed(2)),
    volume: 50000000 + i * 100000,
    turnover: 8000000000 + i * 10000000,
  });
}
const boardByCode = new Map(boards.map((b) => [b.thscode, b]));

/* ---------- HTTP ---------- */

const stats = { total: 0, byPath: {}, byCode: {} };

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}

const ok = (res, data) => send(res, 200, { code: 0, message: 'success', request_id: 'mock', data });

const server = http.createServer((req, res) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Headers', 'x-api-key, content-type, accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === '/__stats') {
    return send(res, 200, stats);
  }

  const key = String(req.headers['x-api-key'] || '').trim();
  if (!key) return send(res, 200, { code: 2001, message: 'Missing X-api-key', request_id: 'mock', data: null });
  if (key !== MOCK_KEY) return send(res, 200, { code: 2003, message: 'Invalid api key', request_id: 'mock', data: null });

  stats.total += 1;
  stats.byPath[url.pathname] = (stats.byPath[url.pathname] || 0) + 1;
  const ts = Date.now();

  if (url.pathname === '/api/a-share-index/catalog/ths-index-list') {
    return ok(res, { timestamp: ts, item: boards.map((b) => ({ thscode: b.thscode, name: b.name })) });
  }

  if (url.pathname === '/api/a-share-index/constituents/ths-stock-list') {
    const code = String(url.searchParams.get('thscode') || '').trim().toUpperCase();
    const b = boardByCode.get(code);
    if (!b) return send(res, 200, { code: 3001, message: 'unknown index', request_id: 'mock', data: null });
    return ok(res, {
      timestamp: ts,
      item: constituentsOf(b.i).map((s) => ({ thscode: s.code, ticker: s.ticker, name: s.name })),
    });
  }

  if (url.pathname === '/api/a-share-index/prices/snapshot') {
    const codes = String(url.searchParams.get('thscodes') || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
    stats.byCode[url.pathname] = Math.max(stats.byCode[url.pathname] || 0, codes.length);
    const item = [];
    for (const c of codes) {
      if (c === '000001.SH') {
        item.push({
          thscode: '000001.SH', ticker: '000001', last_price: 3388.06, price_change: 12.21, price_change_ratio_pct: 0.36,
          open_price: 3370.25, high_price: 3392.18, low_price: 3365.4, prev_price: 3375.85, volume: 321, turnover: 420,
        });
        continue;
      }
      const b = boardByCode.get(c);
      if (!b) continue;
      const prev = Number((b.price - b.zdf).toFixed(2));
      item.push({
        thscode: b.thscode, ticker: b.ticker, last_price: b.price, price_change: b.zdf,
        price_change_ratio_pct: b.zdf, open_price: prev, high_price: b.price, low_price: prev, prev_price: prev,
        volume: b.volume, turnover: b.turnover,
      });
    }
    return ok(res, { timestamp: ts, total: boards.length + 1, item });
  }

  if (url.pathname === '/api/a-share/prices/snapshot') {
    const codes = String(url.searchParams.get('thscodes') || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
    stats.byCode[url.pathname] = Math.max(stats.byCode[url.pathname] || 0, codes.length);
    const item = [];
    for (const c of codes) {
      const s = stockByCode.get(c);
      if (!s) continue;
      if (s.k === 7) {
        item.push({
          thscode: s.code, ticker: s.ticker, last_price: null, price_change: null, price_change_ratio_pct: null,
          open_price: null, high_price: null, low_price: null, prev_price: 12.5, volume: 0, turnover: 0,
        });
        continue;
      }
      if (s.k === 8) {
        item.push({
          thscode: s.code, ticker: s.ticker, last_price: 0, price_change: 0, price_change_ratio_pct: 0,
          open_price: 0, high_price: 0, low_price: 0, prev_price: 15.0, volume: 0, turnover: 0,
        });
        continue;
      }
      const prev = Number((s.price - s.zdf * 0.1).toFixed(2));
      item.push({
        thscode: s.code, ticker: s.ticker, last_price: s.price, price_change: Number((s.price - prev).toFixed(2)),
        price_change_ratio_pct: s.zdf, open_price: prev, high_price: s.price, low_price: prev, prev_price: prev,
        volume: s.volume, turnover: s.turnover,
      });
    }
    return ok(res, { timestamp: ts, total: stocks.length, item });
  }

  return send(res, 404, { code: 1001, message: 'not found', request_id: 'mock', data: null });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock hithink listening http://127.0.0.1:${PORT}  (key=${MOCK_KEY}, boards=${boards.length}, stocks=${stocks.length})`);
});
