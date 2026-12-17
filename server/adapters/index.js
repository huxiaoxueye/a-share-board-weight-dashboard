// 数据源适配器注册表：每个适配器导出 collect(config) 与 fetchIndexStamp()

import { CONFIG } from '../config.js';
import * as tencent from './tencent.js';
import * as hithink from './hithink.js';

const ADAPTERS = { tencent, hithink };

export function getAdapter(config = CONFIG) {
  const provider = config.source?.provider ?? config.source?.name ?? 'hithink';
  const adapter = ADAPTERS[provider];
  if (!adapter) {
    throw new Error(`未知数据源：${provider}（可选：${Object.keys(ADAPTERS).join(' / ')}）`);
  }
  return adapter;
}
