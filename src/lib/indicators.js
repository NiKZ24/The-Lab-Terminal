/* ============================================================================
   THE LAB TERMINAL — indicator math  (v3, phase 3)

   Pure functions, no DOM, no React — so they can be unit-tested headlessly even
   though the canvas chart that consumes them cannot. Each takes plain candle
   arrays ({t,o,h,l,c,v}) or number arrays and returns aligned number arrays
   (null where a value isn't defined yet), which the renderer can map 1:1 to x
   positions.
   ============================================================================ */

export function closes(candles) {
  return (candles || []).map((c) => c.c);
}

/* Session VWAP across the supplied candles: Σ(typical·vol) / Σ(vol). */
export function vwap(candles) {
  const out = [];
  let pv = 0, vv = 0;
  for (let i = 0; i < (candles || []).length; i++) {
    const c = candles[i];
    const typical = (c.h + c.l + c.c) / 3;
    const vol = c.v || 0;
    pv += typical * vol;
    vv += vol;
    out.push(vv > 0 ? pv / vv : c.c);
  }
  return out;
}

/* Exponential moving average. Seeded with an SMA of the first `period` values
   so the line doesn't start with a spike; values before the seed are null. */
export function ema(values, period) {
  const out = new Array((values || []).length).fill(null);
  if (!values || values.length < period || period < 1) return out;
  const k = 2 / (period + 1);
  let seed = 0;
  for (let i = 0; i < period; i++) seed += values[i];
  seed /= period;
  out[period - 1] = seed;
  let prev = seed;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/* Simple moving average (used by tests / optional overlays). */
export function sma(values, period) {
  const out = new Array((values || []).length).fill(null);
  if (!values || period < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}
