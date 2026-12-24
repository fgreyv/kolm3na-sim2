/* kolm3na-sim2 · núcleo de modelos de decisión para CISO (sin dependencias, sin DOM)
 * Expuesto en window.K3 (navegador) o globalThis.K3 (Node, pruebas).
 *
 * Módulos:
 *   - Aleatoriedad reproducible (mulberry32), estadística básica y distribuciones.
 *   - Cartera de controles: reducción multiplicativa del riesgo + optimización bajo presupuesto.
 *   - Pérdida anual (Monte Carlo): frecuencia Poisson × severidad lognormal.
 *   - Tiempo de recuperación: detección, contención, restauración, respaldo y rescate.
 *   - Cadena de suministro: red de proveedores, cascadas y procesos críticos.
 *   - Capacidad del SOC: cola M/M/c (Erlang C), automatización y tiempos de respuesta.
 */
(function (root) {
  "use strict";

  /* ---------- PRNG determinista (mulberry32) ---------- */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rnd) {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  /* ---------- estadística ---------- */
  function mean(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
  function quantile(arr, q) {
    if (!arr.length) return 0;
    const s = Array.from(arr).sort((x, y) => x - y);
    const pos = (s.length - 1) * clamp(q, 0, 1);
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  }
  function hist(values, bins, lo, hi) {
    lo = lo == null ? Math.min(...values) : lo;
    hi = hi == null ? Math.max(...values) : hi;
    if (hi <= lo) hi = lo + 1;
    const counts = new Array(bins).fill(0);
    for (const v of values) {
      let k = Math.floor(((v - lo) / (hi - lo)) * bins);
      if (k === bins) k = bins - 1;
      if (k >= 0 && k < bins) counts[k]++;
    }
    return { lo, hi, bins, counts, max: Math.max(...counts) };
  }
  /* Poisson: Knuth para λ pequeño, aproximación normal para λ grande */
  function poisson(rnd, lam) {
    if (lam <= 0) return 0;
    if (lam < 30) {
      const L = Math.exp(-lam);
      let k = 0, p = 1;
      do { k++; p *= rnd(); } while (p > L);
      return k - 1;
    }
    return Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss(rnd)));
  }
  /* Lognormal con media pedida: E[X] = meanVal, dispersión sigma (desviación del log) */
  function lognormal(rnd, meanVal, sigma) {
    const mu = Math.log(Math.max(1e-9, meanVal)) - (sigma * sigma) / 2;
    return Math.exp(mu + sigma * gauss(rnd));
  }

  /* ============================================================
   * 1) Cartera de controles (inversión / riesgo residual)
   * ============================================================
   * Cada control reduce el riesgo residual en una fracción r (0–1), de forma multiplicativa:
   *   factor = Π (1 − r_i)
   *   reducción = ALE0 · (1 − factor)
   * Selección óptima bajo presupuesto: maximizar la reducción (enumeración exacta si n ≤ 18).
   */
  var CONTROLS = [
    { id: "mfa", cost: 36000, r: 0.45, domain: "identity" },
    { id: "edr", cost: 60000, r: 0.30, domain: "endpoint" },
    { id: "pam", cost: 45000, r: 0.30, domain: "identity" },
    { id: "backups", cost: 70000, r: 0.25, domain: "resilience" },
    { id: "seg", cost: 55000, r: 0.25, domain: "network" },
    { id: "patch", cost: 40000, r: 0.28, domain: "exposure" },
    { id: "aware", cost: 25000, r: 0.18, domain: "people" },
    { id: "phish", cost: 30000, r: 0.22, domain: "email" },
    { id: "soc", cost: 160000, r: 0.30, domain: "operations" },
    { id: "dlp", cost: 40000, r: 0.10, domain: "data" },
    { id: "asm", cost: 35000, r: 0.14, domain: "exposure" },
    { id: "ir", cost: 30000, r: 0.18, domain: "resilience" },
    { id: "crypt", cost: 20000, r: 0.10, domain: "data" },
    { id: "tprm", cost: 25000, r: 0.12, domain: "third-party" }
  ];

  function evalPortfolio(controls, idxs, ale0) {
    let spend = 0, factor = 1;
    for (const i of idxs) { spend += controls[i].cost; factor *= (1 - controls[i].r); }
    const reduction = ale0 * (1 - factor);
    const residual = ale0 * factor;
    const net = reduction - spend;
    return { idxs: Array.from(idxs), spend, factor, reduction, residual, net, roi: spend > 0 ? net / spend : 0, perDollar: spend > 0 ? reduction / spend : 0 };
  }

  function bestPortfolio(controls, budget, ale0) {
    const n = controls.length;
    if (n > 18) { // respaldo voraz por eficiencia
      const order = controls.map((c, i) => ({ i, eff: -Math.log(1 - c.r) / c.cost })).sort((a, b) => b.eff - a.eff);
      const idxs = []; let spend = 0;
      for (const o of order) if (spend + controls[o.i].cost <= budget) { idxs.push(o.i); spend += controls[o.i].cost; }
      return evalPortfolio(controls, idxs, ale0);
    }
    let best = null, bestFactor = 2, bestSpend = 0;
    const total = 1 << n;
    for (let mask = 1; mask < total; mask++) {
      let spend = 0;
      for (let i = 0; i < n; i++) if (mask & (1 << i)) spend += controls[i].cost;
      if (spend > budget) continue;
      let factor = 1;
      for (let i = 0; i < n; i++) if (mask & (1 << i)) factor *= (1 - controls[i].r);
      if (factor < bestFactor - 1e-12 || (Math.abs(factor - bestFactor) <= 1e-12 && spend < bestSpend)) {
        bestFactor = factor; bestSpend = spend; best = mask;
      }
    }
    if (best === null) return evalPortfolio(controls, [], ale0);
    const idxs = [];
    for (let i = 0; i < n; i++) if (best & (1 << i)) idxs.push(i);
    return evalPortfolio(controls, idxs, ale0);
  }

  /* Curva de riesgo residual óptimo para una grilla de presupuestos (para el gráfico) */
  function residualCurve(controls, budgets, ale0) {
    return budgets.map(b => {
      const r = bestPortfolio(controls, b, ale0);
      return { budget: b, spend: r.spend, factor: r.factor, residual: r.residual, reduction: r.reduction };
    });
  }

  /* Pérdida anual Monte Carlo: años con k ~ Poisson(λ) incidentes de severidad lognormal(media L0, σ) */
  function mcAnnualLoss(opts) {
    const n = opts.n || 4000, lam = opts.lambda, L0 = opts.meanLoss, sigma = opts.sigma == null ? 1.0 : opts.sigma;
    const rnd = opts.rnd || rng(opts.seed || 7);
    const out = new Array(n);
    for (let y = 0; y < n; y++) {
      const k = poisson(rnd, lam);
      let s = 0;
      for (let j = 0; j < k; j++) s += lognormal(rnd, L0, sigma);
      out[y] = s;
    }
    return out;
  }

  /* ============================================================
   * 2) Tiempo de recuperación (paro de operación)
   * ============================================================
   * Un incidente: detección + contención + restauración + (rescate si se paga).
   * - Con respaldo sano: restauración más rápida y RPO acotado por la frecuencia de respaldo.
   * - Respaldo inmutable: evita el pago del rescate (y el día extra de paro).
   * - Ensayos de restauración: suben la probabilidad de que el respaldo sirva y bajan el tiempo.
   */
  function downtimeMC(p) {
    const n = p.reps || 3000;
    const rnd = p.rnd || rng(p.seed || 11);
    const rehearsal = clamp(p.rehearsal == null ? 0 : p.rehearsal, 0, 1);
    const immutable = clamp(p.immutable || 0, 0, 1);
    const pOk = clamp(0.55 + 0.40 * rehearsal + 0.05 * immutable, 0, 0.995);
    const losses = new Array(n), downs = new Array(n);
    let pays = 0;
    for (let i = 0; i < n; i++) {
      const det = Math.max(0.5, p.mttd * Math.exp(0.35 * gauss(rnd) - 0.35 * 0.35 / 2));
      const con = Math.max(0.5, p.contain * Math.exp(0.30 * gauss(rnd) - 0.30 * 0.30 / 2));
      const ok = rnd() < pOk;
      const rpo = ok ? (p.backupIntervalH / 2) * rnd() : 48;
      const restore = ok
        ? Math.max(1, p.restoreBase * (1 - 0.55 * rehearsal) * Math.exp(0.25 * gauss(rnd) - 0.25 * 0.25 / 2))
        : Math.max(4, p.restoreBase * 2.5 * Math.exp(0.25 * gauss(rnd) - 0.25 * 0.25 / 2));
      const paid = rnd() < 0.35 * (1 - immutable);
      if (paid) pays++;
      const down = det + con + restore + (paid ? 24 : 0);
      const loss = down * p.costPerHour + rpo * p.costPerHour * 0.15 + (paid ? p.ransomCost : 0);
      losses[i] = loss; downs[i] = down;
    }
    return {
      losses, downs,
      meanLoss: mean(losses), p50Loss: quantile(losses, 0.5), p90Loss: quantile(losses, 0.9), p95Loss: quantile(losses, 0.95),
      meanDown: mean(downs), p90Down: quantile(downs, 0.9), p95Down: quantile(downs, 0.95),
      pPay: pays / n, pOk
    };
  }

  /* ============================================================
   * 3) Cadena de suministro (proveedores)
   * ============================================================
   * Red de proveedores Barabási–Albert; los de mayor grado son críticos.
   * Un año: cada proveedor falla con probabilidad por nivel (α por auditoría);
   * la falla se propaga a vecinos con probabilidad de cascada; los procesos
   * críticos que dependen de un proveedor caído se detienen (salvo redundancia).
   */
  function generateBA(n, m, rnd) {
    m = Math.max(1, Math.min(m, n - 1));
    const adj = Array.from({ length: n }, () => []);
    const add = (u, v) => { if (u !== v && adj[u].indexOf(v) === -1) { adj[u].push(v); adj[v].push(u); } };
    for (let i = 0; i < m + 1 && i < n; i++) for (let j = i + 1; j < m + 1 && j < n; j++) add(i, j);
    for (let v = m + 1; v < n; v++) {
      const deg = adj.map(a => a.length);
      const total = deg.reduce((s, d) => s + d, 0);
      const chosen = new Set();
      let guard = 0;
      while (chosen.size < m && guard < m * 60) {
        let r = rnd() * total, acc = 0, pick = 0;
        for (let i = 0; i < v; i++) { acc += deg[i]; if (r <= acc) { pick = i; break; } }
        chosen.add(pick); guard++;
      }
      chosen.forEach(t => add(v, t));
    }
    return { n, adj };
  }

  function supplierStructure(p) {
    const rnd = rng(p.seed || 21);
    const n = p.n || 40;
    const g = generateBA(n, 2, rnd);
    const deg = g.adj.map(a => a.length);
    const order = deg.map((d, i) => ({ i, d })).sort((a, b) => b.d - a.d || a.i - b.i).map(o => o.i);
    const nc = Math.max(1, Math.round(n * clamp(p.criticalShare == null ? 0.15 : p.criticalShare, 0.02, 0.5)));
    const tier = new Array(n).fill(2);
    for (let k = 0; k < n; k++) { if (k < nc) tier[order[k]] = 0; else if (k < nc * 2) tier[order[k]] = 1; }
    const procs = p.processes || 6;
    const procOf = Array.from({ length: n }, () => []);
    for (const i of order.slice(0, nc)) {
      const k = 1 + (rnd() < 0.3 ? 1 : 0);
      const set = new Set();
      while (set.size < k) set.add(Math.floor(rnd() * procs));
      procOf[i] = [...set];
    }
    return { adj: g.adj, deg, tier, nc, procOf, procs, n };
  }

  function supplierYear(st, p, rnd) {
    const n = st.n, audits = clamp(p.audits || 0, 0, 1);
    const pCrit = (p.pCrit == null ? 0.08 : p.pCrit) * (1 - 0.40 * audits);
    const pHigh = (p.pHigh == null ? 0.04 : p.pHigh) * (1 - 0.40 * audits);
    const pMed = (p.pMed == null ? 0.015 : p.pMed) * (1 - 0.40 * audits);
    const cascade = clamp((p.cascade == null ? 0.35 : p.cascade) * (1 - 0.15 * audits), 0, 0.95);
    const failed = new Uint8Array(n);
    const q = [];
    for (let i = 0; i < n; i++) {
      const pr = st.tier[i] === 0 ? pCrit : st.tier[i] === 1 ? pHigh : pMed;
      if (rnd() < pr) { failed[i] = 1; q.push(i); }
    }
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of st.adj[u]) if (!failed[v] && rnd() < cascade) { failed[v] = 1; q.push(v); }
    }
    const redundancy = clamp(p.redundancy || 0, 0, 1);
    const down = new Set();
    for (let i = 0; i < n; i++) if (failed[i] && st.procOf[i].length) {
      if (st.tier[i] === 0 && rnd() < redundancy * 0.85) continue; // segunda fuente (también puede fallar)
      for (const pr of st.procOf[i]) down.add(pr);
    }
    return { failed, down };
  }

  function supplierMC(p) {
    const st = supplierStructure(p);
    const rnd = rng((p.seed || 21) + 1000);
    const reps = p.reps || 1500;
    const downs = new Array(reps), losses = new Array(reps);
    const hoursPerProc = p.hoursPerProc == null ? 12 : p.hoursPerProc;
    const costPerHour = p.costPerHour == null ? 15000 : p.costPerHour;
    let any = 0;
    for (let y = 0; y < reps; y++) {
      const r = supplierYear(st, p, rnd);
      const d = r.down.size;
      downs[y] = d; losses[y] = d * hoursPerProc * costPerHour;
      if (d > 0) any++;
    }
    return {
      structure: st,
      meanDown: mean(downs), p90Down: quantile(downs, 0.9), maxDown: Math.max(...downs),
      probAny: any / reps, meanLoss: mean(losses), p95Loss: quantile(losses, 0.95),
      hoursPerProc, costPerHour
    };
  }

  /* ============================================================
   * 4) Capacidad del SOC (cola M/M/c · Erlang C)
   * ============================================================
   * λ = alertas por hora (24×7), μ = alertas resueltas por hora y analista, c = analistas por turno.
   * ρ = λ/(c·μ). Si ρ ≥ 1 la cola crece sin límite. La automatización descuenta alertas
   * (autoShare) del flujo que llega a los analistas.
   */
  function erlangC(c, a) {
    if (c <= 0) return 1;
    if (a >= c) return 1;
    let sum = 0, term = 1;
    for (let k = 0; k < c; k++) { if (k > 0) term = term * a / k; sum += term; }
    const last = term * (a / c) / (1 - a / c);
    return last / (sum + last);
  }

  function socMetrics(p) {
    const auto = clamp(p.autoShare || 0, 0, 0.95);
    const alertsDay = p.alertsDay * (1 - auto);
    const lam = alertsDay / 24;               // alertas por hora
    const mu = 60 / Math.max(1, p.minutesPerAlert); // alertas por hora y analista
    const c = Math.max(1, Math.round(p.analystsOnShift));
    const a = lam / mu;
    const rho = a / c;
    const shifts = p.shifts == null ? 3 : p.shifts;
    const cost = c * shifts * (p.costAnalyst == null ? 60000 : p.costAnalyst);
    if (rho >= 1) {
      return { stable: false, rho, erlangC: 1, wqMin: Infinity, mttrMin: Infinity, lq: Infinity, alertsDay, cost,
               analysts: c * shifts, perAnalyst: alertsDay / (c * shifts), backlogDay: Infinity };
    }
    const C = erlangC(c, a);
    const wqH = C / (c * mu - lam);
    const mttrH = wqH + 1 / mu;
    return {
      stable: true, rho, erlangC: C, wqMin: wqH * 60, mttrMin: mttrH * 60, lq: lam * wqH,
      alertsDay, cost, analysts: c * shifts, perAnalyst: alertsDay / (c * shifts),
      backlogDay: lam * wqH * 24
    };
  }

  function socCurve(p, maxC) {
    const out = [];
    for (let c = 1; c <= (maxC || 12); c++) {
      const m = socMetrics(Object.assign({}, p, { analystsOnShift: c }));
      out.push({ c, wqMin: m.stable ? m.wqMin : null, rho: m.rho, stable: m.stable });
    }
    return out;
  }

  root.K3 = {
    rng, gauss, clamp, mean, quantile, hist, poisson, lognormal,
    CONTROLS, evalPortfolio, bestPortfolio, residualCurve, mcAnnualLoss,
    downtimeMC, generateBA, supplierStructure, supplierYear, supplierMC,
    erlangC, socMetrics, socCurve
  };
})(typeof window !== "undefined" ? window : globalThis);
