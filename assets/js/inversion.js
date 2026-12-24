/* kolm3na-sim2 · Módulo 1: cartera de controles */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = k => K3i18n.t(k);
  const MC_N = 3000, SIGMA = 1.0;
  let last = null;

  function fmtM(v) { // US$ compactos
    const a = Math.abs(v);
    if (a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + " M";
    if (a >= 1e3) return "$" + Math.round(v / 1e3) + " k";
    return "$" + Math.round(v);
  }
  function read() {
    return { lambda: +$("i-lambda").value, meanLoss: +$("i-loss").value * 1e6, budget: +$("i-budget").value * 1e3, seed: +$("i-seed").value | 0 };
  }
  function sync() {
    $("o-lambda").textContent = (+$("i-lambda").value).toFixed(2);
    $("o-loss").textContent = (+$("i-loss").value).toFixed(1);
    $("o-budget").textContent = $("i-budget").value;
    $("o-seed").textContent = $("i-seed").value;
  }

  function exceedance(sorted, x) {
    // fracción de años con pérdida > x
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m + 1; else hi = m; }
    return (sorted.length - lo) / sorted.length;
  }

  function run() {
    const p = read();
    const ale0 = p.lambda * p.meanLoss;
    const best = K3.bestPortfolio(K3.CONTROLS, p.budget, ale0);

    // seleccionados con reducción marginal en orden de eficiencia
    const sel = best.idxs.map(i => ({ i, eff: -Math.log(1 - K3.CONTROLS[i].r) / K3.CONTROLS[i].cost })).sort((a, b) => b.eff - a.eff);
    let f = 1;
    sel.forEach(s => { const r = K3.CONTROLS[s.i].r; s.marg = f * r * ale0; f *= (1 - r); });

    // Monte Carlo de pérdida anual (base y residual, misma semilla)
    const base = K3.mcAnnualLoss({ lambda: p.lambda, meanLoss: p.meanLoss, sigma: SIGMA, n: MC_N, seed: p.seed });
    const resid = K3.mcAnnualLoss({ lambda: p.lambda * best.factor, meanLoss: p.meanLoss, sigma: SIGMA, n: MC_N, seed: p.seed });
    const v95base = K3.quantile(base, 0.95), v95res = K3.quantile(resid, 0.95);

    // métricas
    $("m-ale").textContent = fmtM(ale0);
    $("m-red").textContent = fmtM(best.reduction);
    $("m-resid").textContent = fmtM(best.residual);
    $("m-cost").textContent = fmtM(best.spend);
    $("m-ret").textContent = "$" + best.perDollar.toFixed(2);
    $("m-v95").textContent = fmtM(v95base) + " → " + fmtM(v95res);

    // curva de riesgo residual óptimo
    const budgets = [];
    for (let b = 0; b <= 800; b += 50) budgets.push(b * 1000);
    if (budgets.indexOf(p.budget) === -1) budgets.push(p.budget);
    budgets.sort((a, b) => a - b);
    const curve = K3.residualCurve(K3.CONTROLS, budgets, ale0);
    const ch = K3Charts.colors();
    K3Charts.lineChart($("chart-curve"), {
      series: [{ name: t("inv.c.curve"), values: curve.map(c => c.residual), color: ch.accent || "#e0a83a", width: 2.5, dots: true }],
      xValues: budgets.map(b => b / 1000),
      yMin: 0,
      xLabel: t("inv.c.x"),
      xFormat: v => "$" + Math.round(v) + "k",
      marker: { x: p.budget / 1000, label: t("inv.c.marker") + " " + fmtM(best.residual), color: ch.text }
    });

    // curva de excedencia (probabilidad de perder más de X)
    const sb = Array.from(base).sort((a, b) => a - b), sr = Array.from(resid).sort((a, b) => a - b);
    const xmax = Math.max(K3.quantile(sb, 0.995), 1);
    const xs = [], yb = [], yr = [];
    for (let k = 0; k <= 14; k++) {
      const x = (xmax * k) / 14;
      xs.push(x / 1e6); yb.push(exceedance(sb, x) * 100); yr.push(exceedance(sr, x) * 100);
    }
    K3Charts.lineChart($("chart-exceed"), {
      series: [
        { name: t("inv.c.base"), values: yb, color: ch.text, width: 2 },
        { name: t("inv.c.resid"), values: yr, color: ch.ok || "#47c07a", width: 2.5 }
      ],
      xValues: xs, yMin: 0, yMax: 100, xLabel: t("inv.c.x2"), xFormat: v => "$" + v.toFixed(1) + "M"
    });

    // tabla seleccionados
    $("tbl-sel").querySelector("tbody").innerHTML = sel.map(s => {
      const c = K3.CONTROLS[s.i];
      return "<tr><td>" + t("ctl." + c.id) + "</td><td class=\"num\">" + c.cost.toLocaleString("en-US") + "</td><td class=\"num\">" + t("dom." + c.domain) + "</td><td class=\"num\">" + fmtM(s.marg) + " (" + (s.marg / ale0 * 100).toFixed(1) + "%)</td></tr>";
    }).join("");
    $("sel-summary").textContent = t("inv.sel.sum")
      .replace("{n}", sel.length).replace("{total}", K3.CONTROLS.length)
      .replace("{spend}", fmtM(best.spend)).replace("{budget}", fmtM(p.budget))
      .replace("{red}", (best.reduction / ale0 * 100).toFixed(1) + "%");

    // tabla completa
    const chosen = new Set(best.idxs);
    $("tbl-all").querySelector("tbody").innerHTML = K3.CONTROLS.map((c, i) =>
      "<tr><td>" + t("ctl." + c.id) + "</td><td>" + t("dom." + c.domain) + "</td><td class=\"num\">" + c.cost.toLocaleString("en-US") + "</td><td class=\"num\">" + (c.r * 100).toFixed(0) + "%</td><td class=\"num\">" + (chosen.has(i) ? "✔" : "—") + "</td></tr>"
    ).join("");

    $("status").textContent = t("inv.status").replace("{n}", MC_N).replace("{seed}", p.seed);
    last = { p, ale0, best, sel, v95base, v95res, curve };
  }

  function preset(name) {
    const P = {
      pyme: [0.35, 0.6, 120, 7],
      mid: [0.8, 2.5, 300, 7],
      large: [1.6, 6, 650, 7],
      lean: [0.8, 2.5, 150, 7]
    }[name];
    if (!P) return;
    $("i-lambda").value = P[0]; $("i-loss").value = P[1]; $("i-budget").value = P[2]; $("i-seed").value = P[3];
    sync(); run();
  }

  function csv() {
    if (!last) return;
    const rows = [[t("inv.th.control"), t("inv.th.cost"), t("inv.th.dom"), t("inv.th.marg")]];
    last.sel.forEach(s => { const c = K3.CONTROLS[s.i]; rows.push([t("ctl." + c.id), c.cost, t("dom." + c.domain), Math.round(s.marg)]); });
    rows.push([], ["ALE base", Math.round(last.ale0)], ["ALE residual", Math.round(last.best.residual)], ["Costo", Math.round(last.best.spend)], ["ROI", (last.best.roi).toFixed(2)]);
    K3Charts.downloadCSV("kolm3na-cartera.csv", rows);
  }

  $("btn-run").addEventListener("click", run);
  $("btn-csv").addEventListener("click", csv);
  $("btn-png").addEventListener("click", () => K3Charts.downloadPNG($("chart-curve"), "kolm3na-cartera.png"));
  document.querySelectorAll("button.preset").forEach(b => b.addEventListener("click", () => preset(b.dataset.preset)));
  ["i-lambda", "i-loss", "i-budget", "i-seed"].forEach(id => $(id).addEventListener("input", () => { sync(); run(); }));
  document.addEventListener("k3:lang", () => { sync(); run(); });

  // arranque
  K3i18n.apply();
  document.querySelectorAll(".langsw button").forEach(b => b.addEventListener("click", () => K3i18n.setLang(b.dataset.lang)));
  sync();
  run();
})();
