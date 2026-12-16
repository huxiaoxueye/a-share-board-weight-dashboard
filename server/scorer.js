// 计分与排序（纯函数，不做网络与 IO）。
//
// 规则：
//   次数得分 = 个股在 10 个板块的「涨幅前 10」名单中每出现一次计 1 分
//   板块得分 = 个股出现的每一个板块的板块分累加（第 1 名 2.0，逐名 -0.1，第 10 名 1.1）
//   权重得分 = 次数得分 + 板块得分
//   并列排序：权重得分 → 出现板块数 → 最靠前板块名次 → 个股涨幅 → 代码

const round1 = (v) => Math.round(v * 10) / 10;

export function buildRanking(boards, scores) {
  const agg = new Map();

  for (const board of boards) {
    const boardScore = scores[board.rank - 1] ?? 0;
    board.boardScore = boardScore;
    for (const stock of board.stocks) {
      let entry = agg.get(stock.code);
      if (!entry) {
        entry = {
          code: stock.code,
          name: stock.name,
          price: stock.price,
          zdf: stock.zdf,
          countScore: 0,
          boardScore: 0,
          boards: [],
        };
        agg.set(stock.code, entry);
      }
      entry.countScore += 1;
      entry.boardScore = round1(entry.boardScore + boardScore);
      entry.boards.push({
        name: board.name,
        rank: board.rank,
        boardScore,
        zdf: board.zdf,
        stockRank: stock.rank,
      });
    }
  }

  const list = [...agg.values()].map((e) => ({
    ...e,
    totalScore: round1(e.countScore + e.boardScore),
    bestBoardRank: Math.min(...e.boards.map((b) => b.rank)),
  }));

  list.sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      b.countScore - a.countScore ||
      a.bestBoardRank - b.bestBoardRank ||
      b.zdf - a.zdf ||
      a.code.localeCompare(b.code),
  );
  list.forEach((e, i) => {
    e.rank = i + 1;
  });
  return list;
}
