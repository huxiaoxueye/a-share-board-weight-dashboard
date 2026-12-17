import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { CONFIG } from '../server/config.js';
import {
  mapBoard,
  mapStock,
  exclusionReason,
  hsGet,
  collect,
  resetBoardListCache,
} from '../server/adapters/hithink.js';

const KEY = 'test-api-key';
const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200 });

test('同花顺指数快照 → Board 映射', () => {
  const b = mapBoard(
    {
      thscode: '886042.TI',
      price_change_ratio_pct: 3.15,
      price_change: 12.3,
      last_price: 4021.5,
      turnover: 1234560000,
      volume: 100,
    },
    1,
  );
  assert.equal(b.code, '886042.TI');
  assert.equal(b.zdf, 3.15);
  assert.equal(b.zd, 12.3);
  assert.equal(b.index, 4021.5);
  assert.equal(b.turnover, 1234560000);
  assert.equal(b.rank, 1);
  assert.deepEqual(b.stocks, []);
});

test('同花顺个股快照 → Stock 映射（代码标准化、名称由名单补齐）', () => {
  const s = mapStock(
    {
      thscode: '600519.sh',
      name: '贵州茅台',
      last_price: 1500.5,
      price_change: 12.3,
      price_change_ratio_pct: 0.83,
      volume: 1000,
      turnover: 1500000,
    },
    2,
  );
  assert.equal(s.code, '600519.SH');
  assert.equal(s.name, '贵州茅台');
  assert.equal(s.price, 1500.5);
  assert.equal(s.zdf, 0.83);
  assert.equal(s.zd, 12.3);
  assert.equal(s.volume, 1000);
  assert.equal(s.turnover, 1500000);
  assert.equal(s.rank, 2);
});

test('缺失字段按 0 处理，不抛错', () => {
  const s = mapStock({ thscode: '000001.SZ' });
  assert.equal(s.price, 0);
  assert.equal(s.zdf, 0);
  assert.equal(s.name, '');
});

test('剔除规则：ST 与无报价（停牌/未上市/竞价暂无委托）', () => {
  const normal = mapStock({ thscode: '600519.SH', name: '贵州茅台', last_price: 1500, volume: 100 });
  const st = mapStock({ thscode: '600000.SH', name: '*ST测试', last_price: 5, volume: 100 });
  const stLower = mapStock({ thscode: '600001.SH', name: 'st测试', last_price: 5, volume: 100 });
  const suspended = mapStock({ thscode: '000001.SZ', name: '停牌股', last_price: 0, volume: 0 });

  assert.equal(exclusionReason(normal), null);
  assert.equal(exclusionReason(st), 'ST');
  assert.equal(exclusionReason(stLower), 'ST');
  assert.equal(exclusionReason(suspended), '无报价');
});

test('关闭剔除开关后不再剔除', () => {
  const st = mapStock({ thscode: '600000.SH', name: 'ST测试', last_price: 0, volume: 0 });
  assert.equal(exclusionReason(st, { excludeST: false, excludeSuspended: false }), null);
});

test('hsGet：缺少 API Key 时给出明确错误', async () => {
  await assert.rejects(() => hsGet('/api/a-share-index/catalog/ths-index-list', {}, { apiKey: '' }), /缺少同花顺 API Key/);
});

test('hsGet：成功返回 data；业务错误不重试；4001 限流后退避重试成功', async () => {
  const prevFetch = globalThis.fetch;
  const prevWaits = CONFIG.http.rateLimitWaits;
  CONFIG.http.rateLimitWaits = [1, 1, 1];
  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return jsonResponse({ code: 0, data: { item: [1] } });
    };
    const data = await hsGet('/api/test', { a: 1 }, { apiKey: KEY });
    assert.deepEqual(data, { item: [1] });
    assert.equal(calls, 1);

    calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return jsonResponse({ code: 2003, message: '无权限' });
    };
    await assert.rejects(() => hsGet('/api/test', {}, { apiKey: KEY }), /2003/);
    assert.equal(calls, 1, '2003 不应重试');

    calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      const body = calls === 1 ? { code: 4001, message: '限流' } : { code: 0, data: { ok: true } };
      return jsonResponse(body);
    };
    const ok = await hsGet('/api/test', {}, { apiKey: KEY });
    assert.deepEqual(ok, { ok: true });
    assert.equal(calls, 2, '4001 应重试一次后成功');
  } finally {
    globalThis.fetch = prevFetch;
    CONFIG.http.rateLimitWaits = prevWaits;
  }
});

test('collect：板块按涨幅取前 N，每板块剔除 ST/停牌后取前 10 并统计涨跌家数', async () => {
  const prevFetch = globalThis.fetch;
  const prevList = CONFIG.hithink.listFile;
  const prevBatch = CONFIG.hithink.stockBatch;
  const tmp = path.join(os.tmpdir(), `board-list-test-${Date.now()}.json`);
  fs.writeFileSync(
    tmp,
    JSON.stringify({
      source: 'hithink',
      generatedAt: '2026-12-16T00:00:00.000Z',
      sets: {
        concept: {
          label: '概念板块',
          boards: [
            { c: '886001.TI', n: '概念A', s: ['600001.SH', '000001.SZ', '600002.SH', '600009.SH'] },
            { c: '886002.TI', n: '概念B', s: ['600001.SH', '600003.SH'] },
            { c: '886003.TI', n: '概念C', s: ['600004.SH'] },
          ],
        },
        industry: {
          label: '行业板块',
          boards: [
            { c: '881001.TI', n: '行业A', s: ['600001.SH', '600003.SH'] },
            { c: '881002.TI', n: '行业B', s: ['600004.SH'] },
          ],
        },
      },
      stockNames: {
        '600001.SH': '甲股份',
        '000001.SZ': '乙银行',
        '600002.SH': '*ST丙',
        '600009.SH': '停牌丁',
        '600003.SH': '戊科技',
        '600004.SH': '己电子',
      },
    }),
    'utf8',
  );
  CONFIG.hithink.listFile = tmp;
  CONFIG.hithink.stockBatch = 2; // 触发多批合并
  resetBoardListCache();
  const prevKey = process.env.HITHINK_FINANCE_API_KEY;
  process.env.HITHINK_FINANCE_API_KEY = KEY;

  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const codes = u.searchParams.get('thscodes').split(',');
    const items = [];
    for (const code of codes) {
      if (u.pathname.includes('/a-share-index/')) {
        const zdf = { '886001.TI': 5, '886002.TI': 2, '886003.TI': 1, '881001.TI': 4, '881002.TI': 0.5 }[code] ?? 0;
        items.push({ thscode: code, last_price: 1000 + zdf, price_change: zdf, price_change_ratio_pct: zdf });
      } else {
        const table = {
          '600001.SH': { last_price: 10, price_change_ratio_pct: 9.5, volume: 100 },
          '000001.SZ': { last_price: 8, price_change_ratio_pct: -1.2, volume: 100 },
          '600002.SH': { last_price: 5, price_change_ratio_pct: 10, volume: 100 },
          '600009.SH': { last_price: 0, price_change_ratio_pct: 0, volume: 0 },
          '600003.SH': { last_price: 20, price_change_ratio_pct: 3.3, volume: 100 },
          '600004.SH': { last_price: 30, price_change_ratio_pct: 1.1, volume: 100 },
        }[code];
        if (table) items.push({ thscode: code, ...table });
      }
    }
    return jsonResponse({ code: 0, data: { timestamp: 1797000000000, item: items } });
  };

  try {
    const { sets } = await collect(CONFIG);
    const concept = sets.concept;
    const industry = sets.industry;
    assert.equal(concept.total, 3);
    assert.equal(industry.total, 2);
    assert.deepEqual(
      industry.boards.map((b) => [b.rank, b.code, b.name, b.zdf]),
      [
        [1, '881001.TI', '行业A', 4],
        [2, '881002.TI', '行业B', 0.5],
      ],
    );
    assert.deepEqual(industry.boards[0].stocks.map((s) => s.code), ['600001.SH', '600003.SH']);
    assert.deepEqual(industry.boards[1].stocks.map((s) => s.code), ['600004.SH']);
    const { total, boards } = concept;
    assert.equal(total, 3);
    assert.deepEqual(
      boards.map((b) => [b.rank, b.code, b.name, b.zdf]),
      [
        [1, '886001.TI', '概念A', 5],
        [2, '886002.TI', '概念B', 2],
        [3, '886003.TI', '概念C', 1],
      ],
    );

    const a = boards[0];
    assert.equal(a.stockCount, 4);
    assert.deepEqual(a.stocks.map((s) => s.code), ['600001.SH', '000001.SZ']); // 剔除 *ST 与停牌
    assert.deepEqual(a.stocks.map((s) => s.name), ['甲股份', '乙银行']);
    assert.deepEqual(a.stocks.map((s) => s.rank), [1, 2]);
    assert.equal(a.up, 2); // 含被剔除的 *ST 丙（涨跌家数按全部成分股统计）
    assert.equal(a.down, 1);
    assert.equal(a.flat, 1); // 停牌丁
    assert.equal(a.upDown, '2/1');
    assert.deepEqual(a.dropped.map((d) => [d.code, d.reason]), [
      ['600002.SH', 'ST'],
      ['600009.SH', '无报价'],
    ]);
    assert.equal(a.leader.code, '600001.SH');
    assert.equal(a.leader.name, '甲股份');

    const b = boards[1];
    assert.equal(b.stockCount, 2);
    assert.deepEqual(b.stocks.map((s) => [s.code, s.name]), [
      ['600001.SH', '甲股份'],
      ['600003.SH', '戊科技'],
    ]);
  } finally {
    globalThis.fetch = prevFetch;
    CONFIG.hithink.listFile = prevList;
    CONFIG.hithink.stockBatch = prevBatch;
    if (prevKey === undefined) delete process.env.HITHINK_FINANCE_API_KEY;
    else process.env.HITHINK_FINANCE_API_KEY = prevKey;
    resetBoardListCache();
    fs.rmSync(tmp, { force: true });
  }
});
