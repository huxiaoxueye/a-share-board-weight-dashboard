import test from 'node:test';
import assert from 'node:assert/strict';
import { isTradingDay, nextTradingDay } from '../server/calendar.js';

test('普通工作日为交易日', () => {
  assert.deepEqual(isTradingDay('2026-12-11'), { trading: true, reason: '', covered: true });
});

test('周末休市', () => {
  const r = isTradingDay('2026-12-12'); // 周六
  assert.equal(r.trading, false);
  assert.equal(r.reason, '周末休市');
});

test('2026 年法定节假日休市', () => {
  for (const d of ['2026-01-01', '2026-02-16', '2026-02-23', '2026-04-06', '2026-05-01', '2026-06-19', '2026-09-25', '2026-10-01', '2026-10-07']) {
    assert.equal(isTradingDay(d).trading, false, `${d} 应休市`);
  }
});

test('2026 年节后首个交易日开市', () => {
  for (const d of ['2026-01-05', '2026-02-24', '2026-04-07', '2026-05-06', '2026-06-22', '2026-09-28', '2026-10-08']) {
    assert.equal(isTradingDay(d).trading, true, `${d} 应开市`);
  }
});

test('2027 年春节与调休周末休市', () => {
  assert.equal(isTradingDay('2027-02-05').trading, false); // 除夕
  assert.equal(isTradingDay('2027-02-12').trading, false);
  assert.equal(isTradingDay('2027-01-31').trading, false); // 调休上班的周日，A股仍休市
  assert.equal(isTradingDay('2027-02-15').trading, true); // 节后首个交易日
});

test('日历未覆盖年份按工作日处理并标记', () => {
  const r = isTradingDay('2030-03-05');
  assert.equal(r.trading, true);
  assert.equal(r.covered, false);
});

test('下一个交易日跳过周末与节假日', () => {
  assert.equal(nextTradingDay('2026-12-11'), '2026-12-14'); // 周五 → 下周一
  assert.equal(nextTradingDay('2026-09-24'), '2026-09-28'); // 中秋前 → 节后
  assert.equal(nextTradingDay('2026-12-31'), '2027-01-04'); // 跨年跨周末
});
