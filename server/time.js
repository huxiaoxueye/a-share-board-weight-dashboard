// 北京时间工具：全部按 UTC+8 固定偏移计算，不依赖服务器本地时区。

const DTF = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});

const pad = (n) => String(n).padStart(2, '0');

/** 取某一时刻的北京时间各字段 */
export function bjParts(date = new Date()) {
  const p = {};
  for (const { type, value } of DTF.formatToParts(date)) p[type] = value;
  const hour = Number(p.hour) % 24;
  const minute = Number(p.minute);
  const second = Number(p.second);
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: p.weekday,
    hour,
    minute,
    second,
    seconds: hour * 3600 + minute * 60 + second,
    iso: `${p.year}-${p.month}-${p.day}T${pad(hour)}:${pad(minute)}:${pad(second)}+08:00`,
  };
}

/** 'HH:MM' 或 'HH:MM:SS' → 当天秒数 */
export function hms(str) {
  const [h, m, s = 0] = str.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

/** 北京日期 + 当天秒数 → 毫秒时间戳 */
export function epochFromBj(dateStr, seconds) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 0, 0, 0) + (seconds - 8 * 3600) * 1000;
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + n * 86400000);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return names[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function secondsToHms(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
