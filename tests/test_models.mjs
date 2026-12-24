// Pruebas unitarias del núcleo de kolm3na-sim2. Ejecutar: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
new Function(fs.readFileSync(path.join(root, "assets/js/core.js"), "utf8"))();
const K = globalThis.K3;

test("PRNG determinista y estadística básica", () => {
  const a = K.rng(7), b = K.rng(7);
  assert.equal(a(), b());
  assert.deepEqual([K.rng(3)(), K.rng(3)()], [K.rng(3)(), K.rng(3)()]);
  assert.equal(K.mean([1, 2, 3, 4]), 2.5);
  assert.equal(K.quantile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(K.quantile([10], 0.95), 10);
  const h = K.hist([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5, 1, 10);
  assert.equal(h.counts.reduce((s, x) => s + x, 0), 10);
  assert.equal(h.counts[0], 2);
});

test("distribuciones: Poisson y lognormal con la media pedida", () => {
  const rnd = K.rng(5);
  let s = 0;
  for (let i = 0; i < 4000; i++) s += K.poisson(rnd, 0.8);
  assert.ok(Math.abs(s / 4000 - 0.8) < 0.05, "media Poisson ~0.8: " + s / 4000);
  const r2 = K.rng(9);
  let t = 0;
  for (let i = 0; i < 20000; i++) t += K.lognormal(r2, 2.5e6, 1.0);
  assert.ok(Math.abs(t / 20000 - 2.5e6) < 0.08 * 2.5e6, "media lognormal ~2.5M: " + t / 20000);
});

test("cartera de controles: presupuesto, optimalidad exacta y curva monótona", () => {
  const ale0 = 2e6;
  const best = K.bestPortfolio(K.CONTROLS, 300000, ale0);
  assert.ok(best.spend <= 300000, "gasta dentro del presupuesto");
  assert.ok(best.idxs.length > 0 && best.residual < ale0);
  assert.ok(Math.abs(best.reduction - (ale0 - best.residual)) < 1e-6);
  // catálogo pequeño: comparar con fuerza bruta
  const small = [{ cost: 100, r: 0.3 }, { cost: 200, r: 0.4 }, { cost: 150, r: 0.25 }];
  let bf = 1;
  for (let m = 0; m < 8; m++) {
    let c = 0, f = 1;
    for (let i = 0; i < 3; i++) if (m & (1 << i)) { c += small[i].cost; f *= (1 - small[i].r); }
    if (c <= 250 && f < bf) bf = f;
  }
  assert.ok(Math.abs(K.bestPortfolio(small, 250, 1000).factor - bf) < 1e-12);
  assert.equal(K.bestPortfolio(K.CONTROLS, 0, ale0).residual, ale0);
  const curve = K.residualCurve(K.CONTROLS, [0, 100000, 250000, 500000], ale0);
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i].residual <= curve[i - 1].residual + 1e-6);
  assert.ok(K.bestPortfolio(K.CONTROLS, 2000000, ale0).residual < 0.1 * ale0);
});

test("pérdida anual Monte Carlo: media ≈ λ·L y percentiles ordenados", () => {
  const arr = K.mcAnnualLoss({ lambda: 0.8, meanLoss: 2.5e6, sigma: 1.0, n: 3000, seed: 7 });
  assert.equal(arr.length, 3000);
  const m = K.mean(arr);
  assert.ok(Math.abs(m - 2e6) < 0.15 * 2e6, "media ~2M: " + m);
  assert.ok(K.quantile(arr, 0.95) > K.quantile(arr, 0.5));
  assert.ok(K.quantile(arr, 0.5) >= 0);
  assert.deepEqual(K.mcAnnualLoss({ lambda: 0.8, meanLoss: 2.5e6, sigma: 1, n: 50, seed: 3 }), K.mcAnnualLoss({ lambda: 0.8, meanLoss: 2.5e6, sigma: 1, n: 50, seed: 3 }));
});

test("tiempo de recuperación: inmutabilidad y ensayos bajan el p95 y el pago", () => {
  const base = { costPerHour: 25000, mttd: 8, contain: 4, restoreBase: 12, rehearsal: 0, immutable: 0, backupIntervalH: 24, ransomCost: 600000, reps: 2000, seed: 11 };
  const weak = K.downtimeMC(base);
  const solid = K.downtimeMC(Object.assign({}, base, { rehearsal: 0.8, immutable: 1, backupIntervalH: 12 }));
  assert.ok(solid.p95Loss < weak.p95Loss, "p95 baja con mejoras");
  assert.ok(solid.meanLoss < weak.meanLoss);
  assert.equal(solid.pPay, 0, "con inmutable no se paga rescate");
  assert.ok(weak.pPay > 0.2);
  assert.ok(solid.pOk > weak.pOk);
  assert.deepEqual(K.downtimeMC(Object.assign({}, base, { reps: 40 })).losses, K.downtimeMC(Object.assign({}, base, { reps: 40 })).losses);
  const fast = K.downtimeMC(Object.assign({}, base, { mttd: 2 }));
  assert.ok(fast.meanDown < weak.meanDown);
});

test("SOC: Erlang C y cola M/M/c", () => {
  assert.ok(Math.abs(K.erlangC(1, 0.5) - 0.5) < 1e-9);
  assert.ok(Math.abs(K.erlangC(2, 1) - 1 / 3) < 1e-9);
  assert.equal(K.erlangC(2, 2), 1);
  const p = { alertsDay: 400, minutesPerAlert: 15, analystsOnShift: 5, shifts: 3, autoShare: 0, costAnalyst: 60000 };
  const m = K.socMetrics(p);
  assert.ok(m.stable && Math.abs(m.rho - (400 / 24) / (60 / 15) / 5) < 1e-9);
  assert.ok(m.wqMin > 0 && m.mttrMin > m.wqMin);
  assert.equal(m.analysts, 15);
  const sat = K.socMetrics(Object.assign({}, p, { analystsOnShift: 2 }));
  assert.equal(sat.stable, false);
  assert.equal(sat.wqMin, Infinity);
  const auto = K.socMetrics(Object.assign({}, p, { autoShare: 0.6 }));
  assert.ok(auto.rho < m.rho && auto.wqMin < m.wqMin);
  const curve = K.socCurve(p, 8);
  assert.equal(curve.length, 8);
  assert.ok(curve[7].wqMin <= curve[0].wqMin || !curve[0].stable);
});

test("proveedores: estructura determinista, cascada y mitigaciones", () => {
  const p = { n: 40, criticalShare: 0.15, processes: 6, cascade: 0.25, seed: 21, reps: 500, pCrit: 0.05, pHigh: 0.03, pMed: 0.012, audits: 0, redundancy: 0 };
  const st1 = K.supplierStructure(p), st2 = K.supplierStructure(p);
  assert.deepEqual(st1.adj, st2.adj);
  assert.equal(st1.tier.filter(t => t === 0).length, st1.nc);
  assert.equal(st1.nc, 6);
  // al menos un crítico sirve procesos
  assert.ok(st1.procOf.some(x => x.length > 0));
  const y = K.supplierYear(st1, p, K.rng(123));
  assert.ok(y.failed.length === 40 && y.down.size <= 6);
  const base = K.supplierMC(p);
  const mitig = K.supplierMC(Object.assign({}, p, { audits: 1, redundancy: 1 }));
  assert.ok(base.meanDown > mitig.meanDown * 3, "las mitigaciones reducen los procesos caídos");
  assert.ok(base.probAny > mitig.probAny);
  const red = K.supplierMC(Object.assign({}, p, { redundancy: 1 }));
  assert.ok(red.probAny < base.probAny && red.probAny > 0, "redundancia reduce pero no garantiza");
  assert.ok(mitig.meanLoss >= 0 && mitig.p95Loss >= mitig.meanLoss);
});
