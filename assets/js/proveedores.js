/* kolm3na-sim2 · Módulo 3: cadena de suministro */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = k => K3i18n.t(k);
  const REPS = 800;
  const TIER_COL = ["#e0a83a", "#3aa0e0", "#556273"];
  let last = null, clicks = 0, sample = null;

  const fmtM = v => {
    const a = Math.abs(v);
    if (a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + " M";
    if (a >= 1e3) return "$" + Math.round(v / 1e3) + " k";
    return "$" + Math.round(v);
  };

  function read() {
    return {
      n: +$("s-n").value, criticalShare: +$("s-crit").value / 100, processes: +$("s-proc").value,
      audits: +$("s-audits").value / 100, redundancy: +$("s-red").value / 100,
      cascade: +$("s-casc").value / 100, seed: +$("s-seed").value | 0, reps: REPS,
      pCrit: 0.05, pHigh: 0.03, pMed: 0.012, hoursPerProc: 12, costPerHour: 15000
    };
  }
  function sync() {
    $("o-n").textContent = $("s-n").value;
    $("o-crit").textContent = $("s-crit").value + "%";
    $("o-proc").textContent = $("s-proc").value;
    $("o-audits").textContent = $("s-audits").value + "%";
    $("o-red").textContent = $("s-red").value + "%";
    $("o-casc").textContent = $("s-casc").value + "%";
    $("o-seed").textContent = $("s-seed").value;
  }

  function layout(st, w, h) {
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.42;
    const order = Array.from({ length: st.n }, (_, i) => i).sort((a, b) => st.deg[b] - st.deg[a] || a - b);
    const pos = new Array(st.n);
    order.forEach((node, k) => {
      const f = st.n > 1 ? k / (st.n - 1) : 0;
      const r = R * (0.07 + 0.93 * Math.sqrt(f));
      const a = k * 2.399963229728653; // ángulo áureo
      pos[node] = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
    return pos;
  }

  function drawNet() {
    if (!last) return;
    const cv = $("net");
    const g = K3Charts.prep(cv);
    const { ctx, w, h, c } = g;
    const st = last.structure, pos = layout(st, w, h);
    last.pos = pos;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = c.line; ctx.globalAlpha = 0.75; ctx.lineWidth = 1;
    for (let u = 0; u < st.n; u++) for (const v of st.adj[u]) if (v > u) {
      ctx.beginPath(); ctx.moveTo(pos[u].x, pos[u].y); ctx.lineTo(pos[v].x, pos[v].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const failed = sample ? sample.failed : null;
    for (let i = 0; i < st.n; i++) {
      const r = 3.2 + Math.min(9, st.deg[i] * 1.1);
      const isFail = failed && failed[i];
      ctx.beginPath(); ctx.arc(pos[i].x, pos[i].y, isFail ? r + 2.5 : r, 0, Math.PI * 2);
      ctx.fillStyle = isFail ? "#e05a4f" : TIER_COL[st.tier[i]];
      ctx.fill();
      if (isFail) { ctx.strokeStyle = "#ffd0c8"; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    // procesos detenidos en la muestra (esquina)
    if (sample && sample.down.size) {
      ctx.fillStyle = "#47c07a"; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(t("sup.c.down") + ": " + [...sample.down].sort((a, b) => a - b).map(p => p + 1).join(", "), 10, 8);
    }
  }

  function run() {
    const p = read();
    sample = null;
    const r = K3.supplierMC(p);
    last = { p, structure: r.structure, r };
    $("m-down").textContent = r.meanDown.toFixed(2);
    $("m-p90").textContent = String(r.p90Down);
    $("m-any").textContent = (r.probAny * 100).toFixed(0) + "%";
    $("m-loss").textContent = fmtM(r.meanLoss);
    $("m-p95").textContent = fmtM(r.p95Loss);

    // barrido de redundancia
    const levels = [0, 0.25, 0.5, 0.75, 1];
    const vals = levels.map(lv => {
      const q = K3.supplierMC(Object.assign({}, p, { redundancy: lv, reps: 400 }));
      return +(q.probAny * 100).toFixed(1);
    });
    last.sweep = { levels, vals };
    K3Charts.barChart($("chart-red"), {
      labels: levels.map(v => (v * 100) + "%"), values: vals, color: K3Charts.colors().accent || "#e0a83a",
      yMax: 100, highlight: levels.indexOf(p.redundancy)
    });

    $("year-out").textContent = t("sup.year.wait");
    $("status").textContent = t("sup.status").replace("{n}", REPS).replace("{crit}", r.structure.nc).replace("{seed}", p.seed);
    drawNet();
  }

  function simulateYear() {
    if (!last) return;
    const p = last.p, st = last.structure;
    clicks++;
    const rnd = K3.rng(p.seed + 1000 + clicks * 131);
    sample = K3.supplierYear(st, p, rnd);
    let failedCrit = 0;
    for (let i = 0; i < st.n; i++) if (sample.failed[i] && st.tier[i] === 0) failedCrit++;
    let nFail = 0;
    for (let i = 0; i < st.n; i++) if (sample.failed[i]) nFail++;
    const down = sample.down.size;
    const loss = down * p.hoursPerProc * p.costPerHour;
    $("year-out").textContent = t("sup.year.res")
      .replace("{fail}", nFail).replace("{fcrit}", failedCrit)
      .replace("{down}", down).replace("{proc}", st.procs)
      .replace("{hours}", down * p.hoursPerProc).replace("{loss}", fmtM(loss))
      .replace("{list}", down ? [...sample.down].sort((a, b) => a - b).map(x => x + 1).join(", ") : "—");
    drawNet();
  }

  function preset(name) {
    const P = {
      base: [40, 15, 6, 0, 0, 25, 21],
      audit: [40, 15, 6, 100, 0, 25, 21],
      red: [40, 15, 6, 0, 100, 25, 21],
      both: [40, 15, 6, 100, 100, 25, 21]
    }[name];
    if (!P) return;
    $("s-n").value = P[0]; $("s-crit").value = P[1]; $("s-proc").value = P[2];
    $("s-audits").value = P[3]; $("s-red").value = P[4]; $("s-casc").value = P[5]; $("s-seed").value = P[6];
    sync(); run();
  }

  function csv() {
    if (!last) return;
    const rows = [[t("sup.th.k"), t("sup.th.v")],
      ["suppliers", last.p.n], ["criticalShare", last.p.criticalShare], ["processes", last.p.processes],
      ["audits", last.p.audits], ["redundancy", last.p.redundancy], ["cascade", last.p.cascade],
      [], [t("sup.m.down"), last.r.meanDown.toFixed(2)], [t("sup.m.p90"), last.r.p90Down],
      [t("sup.m.any"), (last.r.probAny * 100).toFixed(1) + "%"],
      [t("sup.m.loss"), Math.round(last.r.meanLoss)], [t("sup.m.p95"), Math.round(last.r.p95Loss)],
      [], ["redundancy", t("sup.m.any")]];
    last.sweep.levels.forEach((lv, i) => rows.push([(lv * 100) + "%", last.sweep.vals[i] + "%"]));
    K3Charts.downloadCSV("kolm3na-proveedores.csv", rows);
  }

  $("btn-run").addEventListener("click", run);
  $("btn-year").addEventListener("click", simulateYear);
  $("btn-csv").addEventListener("click", csv);
  $("btn-png").addEventListener("click", () => K3Charts.downloadPNG($("net"), "kolm3na-proveedores.png"));
  document.querySelectorAll("button.preset").forEach(b => b.addEventListener("click", () => preset(b.dataset.preset)));
  ["s-n", "s-crit", "s-proc", "s-audits", "s-red", "s-casc", "s-seed"].forEach(id => $(id).addEventListener("input", () => { sync(); run(); }));
  document.addEventListener("k3:lang", () => { sync(); run(); });

  K3i18n.apply();
  document.querySelectorAll(".langsw button").forEach(b => b.addEventListener("click", () => K3i18n.setLang(b.dataset.lang)));
  sync();
  run();
})();
