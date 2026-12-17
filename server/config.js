import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const CONFIG = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),
  webDist: path.join(__dirname, '..', 'web', 'dist'),

  // provider：hithink（同花顺金融数据，默认）或 tencent（腾讯财经，保留为备选）
  source: { provider: 'hithink', name: 'hithink', label: '同花顺 · 板块指数' },

  // 同花顺金融数据服务（https://github.com/Hithink-Tech-Org/Financial-API）
  // 需要 API Key：环境变量 HITHINK_FINANCE_API_KEY，或用户级凭据文件
  //   Windows  %APPDATA%\hithink-finance\credentials.env
  //   macOS    ~/Library/Application Support/hithink-finance/credentials.env
  //   Linux    ${XDG_CONFIG_HOME:-~/.config}/hithink-finance/credentials.env
  hithink: {
    baseUrl: process.env.HITHINK_BASE_URL || 'https://fuyao.aicubes.cn',
    indexBatch: 400,         // 板块（指数）快照单次批量代码数（实测 390 个一次取完可用）
    stockBatch: 300,         // 个股快照单次批量代码数（实测 600 个一次也可用，留出余量）
    listFile: process.env.BOARD_LIST_FILE || path.join(__dirname, '..', 'standalone', 'board-data.json'),
  },

  board: {
    type: 'gn',              // 腾讯版板块口径（gn=概念）；同花顺版按 views 输出多个视图
    topN: 10,                // 取涨幅前 N 个板块
    fetchStocks: 20,         // 腾讯版：每个板块抓取只数，剔除 ST/停牌后取前 topStocks
    topStocks: 10,
    // 板块分：第 1 名 2.0，逐名递减 0.1，第 10 名 1.1
    scores: [2.0, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1],
    blacklist: [],           // 板块名称黑名单，如 ['昨日首板']
  },

  // 同花顺版输出三个并列视图，各自独立计分
  views: [
    { key: 'concept', label: '概念板块' },      // cn_concept 全部概念指数
    { key: 'industry', label: '行业板块' },     // industry 中的 881xxx（90 个主要行业）
    { key: 'subindustry', label: '细分行业' },  // industry 中的 884xxx（230 个细分行业）
  ],

  filter: {
    excludeST: true,         // 剔除 ST / *ST
    excludeSuspended: true,  // 剔除无有效报价（同花顺：停牌/未上市/竞价暂无委托；腾讯：state 非空或成交量为 0）
  },

  schedule: {
    auction: { start: '09:15', end: '09:25', intervalMs: 60_000 },
    am: { start: '09:30', end: '11:30', intervalMs: 60_000 },
    pm: { start: '13:00', end: '15:00', intervalMs: 60_000 },
  },

  http: {
    timeoutMs: 8000,
    retries: 3,
    backoffMs: [500, 1500, 4000],
    rateLimitWaits: [3000, 9000, 27000],   // 同花顺 4001 限流的退避等待
  },
};
