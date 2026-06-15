/* Pure unit tests for indicator math (phase 3). esbuild→node. */
import { closes, ema, sma, vwap } from "../src/lib/indicators.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  XX  " + m); } };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// VWAP
ok(near(vwap([{ h: 12, l: 8, c: 11, v: 100 }])[0], (12 + 8 + 11) / 3), "vwap single = typical price");
ok(vwap([{ h: 12, l: 8, c: 11, v: 0 }])[0] === 11, "vwap zero-volume falls back to close");
ok(near(vwap([{ h: 10, l: 10, c: 10, v: 1 }, { h: 20, l: 20, c: 20, v: 3 }])[1], 17.5), "vwap is volume-weighted (70/4=17.5)");

// EMA
const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const e3 = ema(v, 3);
ok(e3[0] === null && e3[1] === null, "ema null before seed period");
ok(near(e3[2], 2), "ema seed = SMA of first period (=2)");
ok(near(e3[3], 3), "ema step (k=0.5 → 4*.5 + 2*.5 = 3)");
ok(ema([1, 2], 5).every((x) => x === null), "ema shorter than period → all null");

// SMA
const s = sma([2, 4, 6, 8], 2);
ok(s[0] === null && near(s[1], 3) && near(s[3], 7), "sma sliding window");

// closes
ok(JSON.stringify(closes([{ c: 10 }, { c: 20 }])) === "[10,20]", "closes maps c field");

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
