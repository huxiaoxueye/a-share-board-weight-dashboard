import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRanking } from '../server/scorer.js';

const SCORES = [2.0, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1];

const stock = (code, name, zdf, rank) => ({ code, name, zdf, price: 10, rank });
const board = (rank, name, stocks, zdf = 3) => ({ rank, name, zdf, stocks });

test('单板块单次出现：次数 1 + 板块分', () => {
  const boards = [board(1, 'A', [stock('sz000001', '甲', 5, 1)])];
  const [r] = buildRanking(boards, SCORES);
  assert.equal(r.countScore, 1);
  assert.equal(r.boardScore, 2.0);
  assert.equal(r.totalScore, 3.0);
  assert.equal(r.rank, 1);
  assert.equal(boards[0].boardScore, 2.0);
});

test('多板块累加：次数与板块分分别相加', () => {
  const boards = [
    board(1, 'A', [stock('sz000001', '甲', 5, 1)]),
    board(3, 'C', [stock('sz000001', '甲', 5, 2)]),
    board(10, 'J', [stock('sz000001', '甲', 5, 1)]),
  ];
  const [r] = buildRanking(boards, SCORES);
  assert.equal(r.countScore, 3);
  assert.equal(r.boardScore, 4.9); // 2.0 + 1.8 + 1.1
  assert.equal(r.totalScore, 7.9);
  assert.equal(r.bestBoardRank, 1);
  assert.equal(r.boards.length, 3);
});

test('板块分按名次递减，第十名为 1.1', () => {
  const boards = Array.from({ length: 10 }, (_, i) =>
    board(i + 1, `B${i + 1}`, [stock(`sz00000${i}`, `股${i}`, 1, 1)]),
  );
  const ranking = buildRanking(boards, SCORES);
  const byBoard = new Map(ranking.map((r) => [r.code, r.boardScore]));
  assert.equal(byBoard.get('sz000000'), 2.0);
  assert.equal(byBoard.get('sz000002'), 1.8);
  assert.equal(byBoard.get('sz000009'), 1.1);
});

test('并列排序：权重 → 板块数 → 最靠前板块名次 → 涨幅', () => {
  const boards = [
    board(1, 'A', [stock('sz1', '同分甲', 5, 1), stock('sz2', '同分乙', 6, 2)]),
    board(2, 'B', [stock('sz3', '双板块', 4, 1)]),
    board(5, 'E', [stock('sz3', '双板块', 4, 1)]),
  ];
  const ranking = buildRanking(boards, SCORES);
  // 双板块：2 + (第2名 1.9 + 第5名 1.6) = 5.5；单板块第 1 名：1 + 2.0 = 3.0
  assert.equal(ranking[0].code, 'sz3');
  assert.equal(ranking[0].totalScore, 5.5);
  // 同为 3.0 分：甲乙同在第 1 板块，板块数与最靠前名次相同，按涨幅降序
  assert.deepEqual(
    ranking.slice(1).map((r) => r.code),
    ['sz2', 'sz1'],
  );
});

test('板块成分不足 10 只时如实计入，不补位', () => {
  const boards = [board(1, '小板块', [stock('sz1', '甲', 5, 1), stock('sz2', '乙', 4, 2)])];
  const ranking = buildRanking(boards, SCORES);
  assert.equal(ranking.length, 2);
  assert.equal(boards[0].stocks.length, 2);
});

test('全部涨停不影响排序稳定性', () => {
  const boards = [board(1, 'A', Array.from({ length: 10 }, (_, i) => stock(`sz${i}`, `股${i}`, 10, i + 1)))];
  const ranking = buildRanking(boards, SCORES);
  assert.equal(ranking.length, 10);
  assert.equal(ranking[0].totalScore, 3.0);
  assert.deepEqual(
    ranking.map((r) => r.code),
    Array.from({ length: 10 }, (_, i) => `sz${i}`),
  );
});
