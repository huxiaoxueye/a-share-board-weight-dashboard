// 单轮采集并打印结果，用于验证与排查：npm run once

import { collectRound } from './collector.js';

const snap = await collectRound();

console.log(`交易日 ${snap.tradeDate}  更新时间 ${snap.updatedAt}  耗时 ${snap.costMs}ms`);
const views = Object.values(snap.views ?? {});
for (const v of views) {
  console.log(`\n=== ${v.label}：板块总数 ${v.boardTotal}，取前 ${v.boards.length} 个 ===`);
  for (const b of v.boards) {
    console.log(
      `  ${String(b.rank).padStart(2)} ${b.name.padEnd(12, '　')} ${b.zdf.toFixed(2).padStart(6)}%  ` +
        `板块分 ${b.boardScore.toFixed(1)}  成分 ${b.stockCount} 只  取 ${b.stocks.length} 只  剔除 ${b.dropped.length}`,
    );
  }
  console.log(`去重个股 ${v.ranking.length} 只，多板块共振 ${v.ranking.filter((s) => s.countScore > 1).length} 只`);
  console.log('权重榜前 10：');
  for (const s of v.ranking.slice(0, 10)) {
    const boards = s.boards.map((b) => `${b.name}(${b.rank})`).join(' + ');
    console.log(
      `  ${String(s.rank).padStart(2)} ${s.name.padEnd(8, '　')} ${s.code}  ${s.zdf.toFixed(2).padStart(6)}%  ` +
        `次数 ${s.countScore} + 板块 ${s.boardScore.toFixed(1)} = ${s.totalScore.toFixed(1)}  ${boards}`,
    );
  }
  if (v.dropped.length) {
    console.log(`剔除 ${v.dropped.length} 只：`, v.dropped.map((d) => `${d.name}(${d.reason})`).join('、'));
  }
}
