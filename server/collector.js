// 一轮采集：板块排行 → 各板块成分股 → 计分。任何一步失败则整轮失败，
// 保证榜单口径一致（不允许部分板块用旧数据、部分用新数据）。

import { CONFIG } from './config.js';
import { fetchBoards, fetchBoardStocks, mapBoard } from './adapters/tencent.js';
import { buildRanking } from './scorer.js';
import { bjParts } from './time.js';

export async function collectRound(config = CONFIG) {
  const started = Date.now();
  const { total, raw } = await fetchBoards(config);
  const boards = raw.map((b, i) => mapBoard(b, i + 1));

  const results = await Promise.allSettled(boards.map((b) => fetchBoardStocks(b.code, config)));
  const failed = results
    .map((r, i) => (r.status === 'rejected' ? `${boards[i].name}：${r.reason?.message}` : null))
    .filter(Boolean);
  if (failed.length) throw new Error(`成分股抓取失败 → ${failed.join('；')}`);

  const dropped = [];
  results.forEach((r, i) => {
    const { stocks, total: stockCount, dropped: d } = r.value;
    boards[i].stocks = stocks;
    boards[i].stockCount = stockCount;
    boards[i].dropped = d;
    for (const item of d) dropped.push({ ...item, board: boards[i].name });
  });

  const ranking = buildRanking(boards, config.board.scores);
  const parts = bjParts();

  return {
    version: Date.now(),
    tradeDate: parts.date,
    updatedAt: parts.iso,
    source: config.source,
    boardTotal: total,
    boards,
    ranking,
    dropped,
    costMs: Date.now() - started,
  };
}
