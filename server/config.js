import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const CONFIG = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),
  webDist: path.join(__dirname, '..', 'web', 'dist'),

  source: { name: 'tencent', label: '腾讯财经 · 概念板块' },

  board: {
    type: 'gn',              // gn=概念板块 hy=行业一级 hy2=行业二级
    topN: 10,                // 取涨幅前 N 个板块
    fetchStocks: 20,         // 每个板块抓取只数，剔除 ST/停牌后取前 topStocks
    topStocks: 10,
    // 板块分：第 1 名 2.0，逐名递减 0.1，第 10 名 1.1
    scores: [2.0, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1],
    blacklist: [],           // 板块名称黑名单，如 ['昨日首板']
  },

  filter: {
    excludeST: true,         // 剔除 ST / *ST
    excludeSuspended: true,  // 剔除停牌（state 非空或成交量为 0）
  },

  schedule: {
    auction: { start: '09:15', end: '09:25', intervalMs: 60_000 },
    am: { start: '09:30', end: '11:30', intervalMs: 300_000 },
    pm: { start: '13:00', end: '15:00', intervalMs: 300_000 },
  },

  http: {
    timeoutMs: 5000,
    retries: 3,
    backoffMs: [500, 1500, 4000],
  },
};
