import { Candle, ClosedTrade, Timeframe } from '../types';

export function generateSampleCandles(count = 360): Candle[] {
  const candles: Candle[] = [];
  const start = Math.floor(new Date('2026-12-28T09:15:00+05:30').getTime() / 1000);
  let price = 24250;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const time = start + i * 60;
    const drift = Math.sin(i / 28) * 3.5 + (rand() - 0.49) * 14;
    const open = Number(price.toFixed(2));
    const close = Number((open + drift).toFixed(2));
    const high = Number((Math.max(open, close) + rand() * 8).toFixed(2));
    const low = Number((Math.min(open, close) - rand() * 8).toFixed(2));
    const volume = Math.round(12000 + rand() * 48000);
    candles.push({ time, open, high, low, close, volume });
    price = close;
  }
  return candles;
}

export function aggregateTimeframe(candles: Candle[], tf: Timeframe): Candle[] {
  const mult = tf === '1m' ? 1 : tf === '2m' ? 2 : tf === '3m' ? 3 : 5;
  if (mult === 1 || candles.length === 0) return candles;

  const bucketSec = mult * 60;
  const result: Candle[] = [];
  let current: Candle | null = null;
  let currentBucket = -1;

  for (const c of candles) {
    const bucket = Math.floor(c.time / bucketSec) * bucketSec;
    if (bucket !== currentBucket) {
      if (current) result.push(current);
      currentBucket = bucket;
      current = {
        time: bucket,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume
      };
    } else if (current) {
      current.high = Math.max(current.high, c.high);
      current.low = Math.min(current.low, c.low);
      current.close = c.close;
      current.volume += c.volume;
    }
  }
  if (current) result.push(current);
  return result;
}

export function parseCsvCandles(text: string): { candles: Candle[]; error?: string } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { candles: [], error: 'CSV must contain a header row and at least one OHLCV row.' };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/["']/g, ''));
  const findIdx = (keys: string[]) => headers.findIndex((h) => keys.some((k) => h === k || h.includes(k)));

  const tIdx = findIdx(['time', 'date', 'timestamp', 'datetime']);
  const oIdx = findIdx(['open']);
  const hIdx = findIdx(['high']);
  const lIdx = findIdx(['low']);
  const cIdx = findIdx(['close']);
  const vIdx = findIdx(['volume', 'vol']);

  if ([tIdx, oIdx, hIdx, lIdx, cIdx].some((i) => i === -1)) {
    return {
      candles: [],
      error: 'Missing required columns. Expected date/timestamp, open, high, low, close (volume optional).'
    };
  }

  const map = new Map<number, Candle>();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/["']/g, ''));
    if (cols.length < 5) continue;

    const rawTime = cols[tIdx];
    let ts: number;
    if (/^\d+$/.test(rawTime)) {
      const n = Number(rawTime);
      ts = n > 1e12 ? Math.floor(n / 1000) : n;
    } else {
      const parsed = Date.parse(rawTime);
      if (Number.isNaN(parsed)) continue;
      ts = Math.floor(parsed / 1000);
    }

    const open = Number(cols[oIdx]);
    const high = Number(cols[hIdx]);
    const low = Number(cols[lIdx]);
    const close = Number(cols[cIdx]);
    const volume = vIdx !== -1 ? Number(cols[vIdx]) || 0 : 0;

    if (![open, high, low, close].every((v) => Number.isFinite(v) && v > 0)) continue;
    if (high < Math.max(open, close) || low > Math.min(open, close)) continue;

    map.set(ts, { time: ts, open, high, low, close, volume });
  }

  const sorted = Array.from(map.values()).sort((a, b) => a.time - b.time);
  if (sorted.length === 0) {
    return { candles: [], error: 'No valid OHLC rows were found in the uploaded CSV.' };
  }
  return { candles: sorted };
}

export function exportTradesCsv(trades: ClosedTrade[]): void {
  const header = 'Instrument,Side,Qty,Entry Price,Exit Price,Realized PnL,Reason,Closed At';
  const rows = trades.map((t) =>
    [
      t.instrument,
      t.side,
      t.qty,
      t.entryPrice.toFixed(2),
      t.exitPrice.toFixed(2),
      t.realizedPnl.toFixed(2),
      t.reason,
      new Date(t.closedAt).toISOString()
    ].join(',')
  );
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `strike-replay-trades-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
