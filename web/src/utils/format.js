export const fmt = (v, d = 2) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(d) : '--';
};

export const pct = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '--';
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

export const dirClass = (v) => (Number(v) >= 0 ? 'text-up' : 'text-down');
export const arrow = (v) => (Number(v) >= 0 ? '▲' : '▼');
export const upper = (c) => String(c ?? '').toUpperCase();

/** 剩余秒数 → mm:ss */
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** ISO(+08:00) → HH:MM:SS */
export function clock(iso) {
  if (!iso) return '--:--:--';
  const m = String(iso).match(/T(\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : String(iso);
}
