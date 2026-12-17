// 一轮采集：由数据源适配器取「板块涨幅前 N + 各板块成分股涨幅前 10」，再计分。
// 任何一步失败则整轮失败，保证榜单口径一致（不允许部分板块用旧数据、部分用新数据）。

import { CONFIG } from './config.js';
import { getAdapter } from './adapters/index.js';
import { buildRanking } from './scorer.js';
import { bjParts } from './time.js';

export async function collectRound(config = CONFIG) {
  const started = Date.now();
  const adapter = getAdapter(config);
  const { total, boards } = await adapter.collect(config);

  const dropped = [];
  for (const b of boards) {
    for (const item of b.dropped ?? []) dropped.push({ ...item, board: b.name });
  }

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
