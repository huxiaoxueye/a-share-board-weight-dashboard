import fs from 'node:fs';
import { addDays, weekdayOf } from './time.js';

const raw = JSON.parse(fs.readFileSync(new URL('./calendar.json', import.meta.url), 'utf8'));
const cache = new Map();

function holidaySet(year) {
  if (cache.has(year)) return cache.get(year);
  const set = new Set();
  for (const [start, end] of raw.holidays[year] ?? []) {
    let cur = start;
    while (cur <= end) {
      set.add(cur);
      cur = addDays(cur, 1);
    }
  }
  cache.set(year, set);
  return set;
}

/**
 * 判断是否为 A 股交易日。
 * covered=false 表示该年份不在日历内，此时按工作日处理并由指数快照兜底校验。
 */
export function isTradingDay(dateStr) {
  const weekday = weekdayOf(dateStr);
  const year = dateStr.slice(0, 4);
  const covered = Boolean(raw.holidays[year]);
  if (weekday === 'Sat' || weekday === 'Sun') {
    return { trading: false, reason: '周末休市', covered };
  }
  if (!covered) {
    return { trading: true, reason: '交易日历未覆盖该年份，按工作日处理', covered: false };
  }
  if (holidaySet(year).has(dateStr)) {
    return { trading: false, reason: '节假日休市', covered: true };
  }
  return { trading: true, reason: '', covered: true };
}

export function nextTradingDay(dateStr, maxLookahead = 30) {
  let cur = addDays(dateStr, 1);
  for (let i = 0; i < maxLookahead; i++) {
    if (isTradingDay(cur).trading) return cur;
    cur = addDays(cur, 1);
  }
  return cur;
}
