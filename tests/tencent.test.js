import test from 'node:test';
import assert from 'node:assert/strict';
import { mapBoard, mapStock, exclusionReason } from '../server/adapters/tencent.js';

test('腾讯板块字段映射', () => {
  const raw = {
    code: 'pt02020003',
    name: '黄酒概念',
    zdf: '6.11',
    zd: '66.77',
    zxj: '1159.20',
    zgb: '4/4',
    hsl: '8.66',
    turnover: '345308',
    zsz: '282.26',
    lzg: { code: 'sh601579', name: '会稽山', zdf: '9.98' },
  };
  const b = mapBoard(raw, 1);
  assert.equal(b.code, 'pt02020003');
  assert.equal(b.name, '黄酒概念');
  assert.equal(b.zdf, 6.11);
  assert.equal(b.upDown, '4/4');
  assert.equal(b.leader.name, '会稽山');
  assert.equal(b.leader.zdf, 9.98);
  assert.deepEqual(b.stocks, []);
});

test('腾讯个股字段映射：字符串转数值', () => {
  const raw = {
    code: 'sz000721',
    name: '西安饮食',
    zdf: '10.07',
    zxj: '8.31',
    zd: '0.76',
    zf: '2.38',
    hsl: '12.99',
    lb: '2.09',
    ltsz: '42.58',
    zsz: '47.69',
    pe_ttm: '-40.63',
    volume: '665636.00',
    turnover: '55143',
    state: '',
  };
  const s = mapStock(raw, 1);
  assert.equal(s.code, 'sz000721');
  assert.equal(s.price, 8.31);
  assert.equal(s.zdf, 10.07);
  assert.equal(s.pe, -40.63);
  assert.equal(s.volume, 665636);
  assert.equal(s.rank, 1);
});

test('缺失字段按 0 处理，不抛错', () => {
  const s = mapStock({ code: 'sh600000', name: '测试' });
  assert.equal(s.price, 0);
  assert.equal(s.zdf, 0);
  assert.equal(s.state, '');
});

test('剔除规则：ST 与停牌', () => {
  const normal = mapStock({ code: 'sz1', name: '正常股', volume: '100' });
  const st = mapStock({ code: 'sz2', name: '*ST测试', volume: '100' });
  const stLower = mapStock({ code: 'sz3', name: 'st测试', volume: '100' });
  const suspended = mapStock({ code: 'sz4', name: '停牌股', volume: '0' });
  const stateFlag = mapStock({ code: 'sz5', name: '状态股', volume: '100', state: 'P' });

  assert.equal(exclusionReason(normal), null);
  assert.equal(exclusionReason(st), 'ST');
  assert.equal(exclusionReason(stLower), 'ST');
  assert.equal(exclusionReason(suspended), '停牌');
  assert.equal(exclusionReason(stateFlag), '停牌');
});

test('关闭剔除开关后不再剔除', () => {
  const st = mapStock({ code: 'sz2', name: 'ST测试', volume: '0' });
  assert.equal(exclusionReason(st, { excludeST: false, excludeSuspended: false }), null);
});
