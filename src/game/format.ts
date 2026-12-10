const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs < 1000) {
    if (abs === 0) return '0';
    if (abs < 10) return sign + (Math.round(abs * 10) / 10).toString().replace(/\.0$/, '');
    return sign + Math.floor(abs).toString();
  }

  const tier = Math.floor(Math.log10(abs) / 3);
  if (tier < SUFFIXES.length) {
    const scale = Math.pow(10, tier * 3);
    const scaled = abs / scale;
    const formatted = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
    return `${sign}${formatted.replace(/\.0+$|(\.\d*[1-9])0+$/, '$1')}${SUFFIXES[tier]}`;
  }

  return `${sign}${abs.toExponential(2)}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}시간 ${String(m).padStart(2, '0')}분 ${String(s).padStart(2, '0')}초`;
  }
  return `${m}분 ${String(s).padStart(2, '0')}초`;
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  if (safe < 10) return safe.toFixed(1) + 's';
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  if (m > 0) return `${m}:${String(s).padStart(2, '0')}`;
  return `${Math.ceil(safe)}s`;
}

export function formatGrowth(current: number, previous: number): string | null {
  if (previous <= 0 || current <= 0) return null;
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.round(pct);
  return `${rounded >= 0 ? '+' : ''}${rounded}%`;
}
