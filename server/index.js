import fs from 'node:fs';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';

import { CONFIG } from './config.js';
import { bjParts, sleep } from './time.js';
import { isTradingDay } from './calendar.js';
import {
  resolveSession,
  nextTickAt,
  currentIntervalMs,
  SESSION_LABEL,
  PM_END,
} from './scheduler.js';
import { collectRound } from './collector.js';
import { getAdapter } from './adapters/index.js';
import { saveSnapshot, loadSnapshot, archiveSnapshot } from './store.js';

const log = (...args) => console.log(new Date().toISOString(), ...args);

const state = {
  snapshot: null,
  lastError: null,
  lastAttemptAt: null,
  consecutiveFailures: 0,
  rounds: 0,
  archived: new Set(),
  lastSkip: null,
  openDate: null, // 已确认今日开市的日期（YYYY-MM-DD）
};

async function runRound() {
  state.lastAttemptAt = Date.now();
  try {
    const snapshot = await collectRound();
    state.snapshot = snapshot;
    state.lastError = null;
    state.consecutiveFailures = 0;
    state.rounds += 1;
    await saveSnapshot(snapshot);
    const summary = Object.values(snapshot.views ?? {})
      .map((v) => `${v.label}：板块${v.boards.length}/个股${v.ranking.length}`)
      .join('，');
    log(`采集成功 第${state.rounds}轮 ${summary} 耗时${snapshot.costMs}ms`);
  } catch (err) {
    state.lastError = err.message;
    state.consecutiveFailures += 1;
    log(`采集失败（连续 ${state.consecutiveFailures} 次）：${err.message}`);
  }
}

async function maybeArchive() {
  const parts = bjParts();
  const snap = state.snapshot;
  if (!snap || snap.tradeDate !== parts.date) return;
  if (parts.seconds < PM_END || state.archived.has(snap.tradeDate)) return;
  await archiveSnapshot(snap);
  state.archived.add(snap.tradeDate);
  log(`已归档 ${snap.tradeDate}`);
}

/** 主循环：按交易日时段抓取，其余时间休眠到下一个更新点 */
async function loop() {
  for (;;) {
    const parts = bjParts();
    const cal = isTradingDay(parts.date);
    const sess = resolveSession(parts, cal);

    if (sess.shouldFetch) {
      let skip = false;
      if (sess.session === 'TRADING' && state.openDate !== parts.date) {
        // 交易日兜底校验：交易时段指数快照日期不是今天，说明日历缺失或临时休市。
        // 确认今日开市后当天不再重复查，避免每轮多占一次请求额度。
        const stamp = await getAdapter().fetchIndexStamp().catch(() => null);
        if (stamp?.date === parts.date) {
          state.openDate = parts.date;
        } else if (stamp) {
          skip = true;
          state.lastSkip = `指数快照日期为 ${stamp.date}，判定今日非交易日`;
          log(`跳过采集：${state.lastSkip}`);
        }
      }
      if (!skip) await runRound();
    }

    await maybeArchive();

    const after = bjParts();
    const next = nextTickAt(after, isTradingDay(after.date));
    await sleep(Math.max(500, next - Date.now()));
  }
}

function buildResponse() {
  const parts = bjParts();
  const cal = isTradingDay(parts.date);
  const sess = resolveSession(parts, cal);
  const next = nextTickAt(parts, cal);
  const interval = currentIntervalMs(parts, cal);
  const snap = state.snapshot;

  let stale = !snap || state.consecutiveFailures > 0;
  let staleReason = !snap
    ? '尚未采集到数据'
    : state.consecutiveFailures > 0
      ? `最近 ${state.consecutiveFailures} 次采集失败：${state.lastError}`
      : null;
  if (!stale && interval && Date.now() - snap.version > interval * 2.5) {
    stale = true;
    staleReason = '数据超过两个更新周期未刷新';
  }

  return {
    serverTime: parts.iso,
    tradeDate: snap?.tradeDate ?? parts.date,
    session: sess.session,
    sessionLabel: SESSION_LABEL[sess.session],
    calendarCovered: cal.covered,
    calendarNote: cal.covered ? '' : cal.reason,
    nextUpdateAt: bjParts(new Date(next)).iso,
    intervalMs: interval,
    stale,
    staleReason,
    source: snap?.source ?? CONFIG.source,
    version: snap?.version ?? 0,
    updatedAt: snap?.updatedAt ?? null,
    primary: snap?.primary ?? 'concept',
    views: snap?.views ?? {},
  };
}

async function main() {
  state.snapshot = await loadSnapshot();

  const app = Fastify({ logger: false });

  app.get('/api/snapshot', async () => buildResponse());

  app.get('/api/health', async () => ({
    ok: true,
    serverTime: bjParts().iso,
    rounds: state.rounds,
    consecutiveFailures: state.consecutiveFailures,
    lastError: state.lastError,
    lastAttemptAt: state.lastAttemptAt ? bjParts(new Date(state.lastAttemptAt)).iso : null,
    lastSkip: state.lastSkip,
    snapshotUpdatedAt: state.snapshot?.updatedAt ?? null,
    source: state.snapshot?.source ?? CONFIG.source,
  }));

  if (fs.existsSync(CONFIG.webDist)) {
    await app.register(fastifyStatic, { root: CONFIG.webDist, prefix: '/' });
    app.setNotFoundHandler(async (req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'not found' });
      return reply.sendFile('index.html');
    });
  } else {
    log(`未找到前端构建产物 ${CONFIG.webDist}，仅提供 API`);
  }

  await app.listen({ port: CONFIG.port, host: CONFIG.host });
  log(`服务已启动 http://${CONFIG.host}:${CONFIG.port}`);

  loop().catch((err) => log('调度循环异常：', err));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
