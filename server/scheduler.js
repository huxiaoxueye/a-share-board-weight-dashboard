// 时段判定与下一次更新时刻。全部按北京时间计算。

import { CONFIG } from './config.js';
import { hms, epochFromBj } from './time.js';
import { nextTradingDay } from './calendar.js';

const S = CONFIG.schedule;
export const AUCTION_START = hms(S.auction.start);
export const AUCTION_END = hms(S.auction.end);
export const AM_START = hms(S.am.start);
export const AM_END = hms(S.am.end);
export const PM_START = hms(S.pm.start);
export const PM_END = hms(S.pm.end);

export const SESSION_LABEL = {
  CLOSED: '休市',
  PRE_OPEN: '开盘前',
  AUCTION: '集合竞价',
  BREAK: '开盘等待',
  TRADING: '交易中',
  LUNCH: '午间休市',
  AFTER_CLOSE: '已收盘',
};

/** 当前时段；shouldFetch 表示该时段是否需要抓取 */
export function resolveSession(parts, cal) {
  if (!cal.trading) return { session: 'CLOSED', shouldFetch: false };
  const t = parts.seconds;
  if (t < AUCTION_START) return { session: 'PRE_OPEN', shouldFetch: false };
  if (t <= AUCTION_END) return { session: 'AUCTION', shouldFetch: true };
  if (t < AM_START) return { session: 'BREAK', shouldFetch: false };
  if (t <= AM_END) return { session: 'TRADING', shouldFetch: true };
  if (t < PM_START) return { session: 'LUNCH', shouldFetch: false };
  if (t <= PM_END) return { session: 'TRADING', shouldFetch: true };
  return { session: 'AFTER_CLOSE', shouldFetch: false };
}

/** 下一次更新的毫秒时间戳 */
export function nextTickAt(parts, cal) {
  const { date, seconds: t } = parts;
  const nextDayOpen = () => epochFromBj(nextTradingDay(date), AUCTION_START);

  if (!cal.trading) return nextDayOpen();
  if (t < AUCTION_START) return epochFromBj(date, AUCTION_START);

  if (t < AUCTION_END) {
    const next = Math.floor(t / 60) * 60 + 60;
    return epochFromBj(date, Math.min(next, AUCTION_END));
  }
  if (t < AM_START) return epochFromBj(date, AM_START);

  if (t < AM_END) {
    const next = Math.floor(t / 300) * 300 + 300;
    return epochFromBj(date, Math.min(next, AM_END));
  }
  if (t < PM_START) return epochFromBj(date, PM_START);

  if (t < PM_END) {
    const next = Math.floor(t / 300) * 300 + 300;
    return epochFromBj(date, Math.min(next, PM_END));
  }
  return nextDayOpen();
}

/** 当前时段对应的更新间隔（毫秒），非更新时段返回 null */
export function currentIntervalMs(parts, cal) {
  const { session } = resolveSession(parts, cal);
  if (session === 'AUCTION') return S.auction.intervalMs;
  if (session === 'TRADING') return S.am.intervalMs;
  return null;
}
