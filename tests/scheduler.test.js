import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSession, nextTickAt, currentIntervalMs } from '../server/scheduler.js';
import { epochFromBj, hms } from '../server/time.js';

const parts = (date, time) => ({ date, seconds: hms(time) });
const OPEN = { trading: true, covered: true, reason: '' };
const CLOSED = { trading: false, covered: true, reason: '周末休市' };

test('时段判定', () => {
  const cases = [
    ['09:00:00', 'PRE_OPEN'],
    ['09:15:00', 'AUCTION'],
    ['09:25:00', 'AUCTION'],
    ['09:26:00', 'BREAK'],
    ['09:30:00', 'TRADING'],
    ['11:30:00', 'TRADING'],
    ['11:31:00', 'LUNCH'],
    ['13:00:00', 'TRADING'],
    ['15:00:00', 'TRADING'],
    ['15:01:00', 'AFTER_CLOSE'],
  ];
  for (const [time, expected] of cases) {
    assert.equal(resolveSession(parts('2026-12-11', time), OPEN).session, expected, time);
  }
});

test('非交易日一律休市且不抓取', () => {
  const s = resolveSession(parts('2026-12-12', '10:00:00'), CLOSED);
  assert.equal(s.session, 'CLOSED');
  assert.equal(s.shouldFetch, false);
});

test('集合竞价每分钟更新', () => {
  assert.equal(nextTickAt(parts('2026-12-11', '09:15:00'), OPEN), epochFromBj('2026-12-11', hms('09:16:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '09:24:30'), OPEN), epochFromBj('2026-12-11', hms('09:25:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '09:25:00'), OPEN), epochFromBj('2026-12-11', hms('09:30:00')));
  assert.equal(currentIntervalMs(parts('2026-12-11', '09:20:00'), OPEN), 60_000);
});

test('交易时段每分钟对齐整点', () => {
  assert.equal(nextTickAt(parts('2026-12-11', '09:30:00'), OPEN), epochFromBj('2026-12-11', hms('09:31:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '10:02:10'), OPEN), epochFromBj('2026-12-11', hms('10:03:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '11:29:20'), OPEN), epochFromBj('2026-12-11', hms('11:30:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '11:30:00'), OPEN), epochFromBj('2026-12-11', hms('13:00:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '14:59:10'), OPEN), epochFromBj('2026-12-11', hms('15:00:00')));
  assert.equal(currentIntervalMs(parts('2026-12-11', '10:00:00'), OPEN), 60_000);
  assert.equal(currentIntervalMs(parts('2026-12-11', '14:00:00'), OPEN), 60_000);
});

test('午休与收盘后跳到下一个交易时段', () => {
  assert.equal(nextTickAt(parts('2026-12-11', '12:00:00'), OPEN), epochFromBj('2026-12-11', hms('13:00:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '15:00:00'), OPEN), epochFromBj('2026-12-14', hms('09:15:00')));
  assert.equal(nextTickAt(parts('2026-12-11', '08:00:00'), OPEN), epochFromBj('2026-12-11', hms('09:15:00')));
  assert.equal(currentIntervalMs(parts('2026-12-11', '12:00:00'), OPEN), null);
});

test('非交易日跳到下一个交易日 09:15', () => {
  assert.equal(nextTickAt(parts('2026-12-12', '10:00:00'), CLOSED), epochFromBj('2026-12-14', hms('09:15:00')));
});
