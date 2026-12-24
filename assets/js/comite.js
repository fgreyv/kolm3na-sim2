/* kolm3na-sim2 · Módulo 5: resumen para el comité */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = k => K3i18n.t(k);
  let last = null;

  const fmtM = v => {
    const a = Math.abs(v);
    if (a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + " M";
    if (a >= 1e3) return "$" + Math.round(v / 1e3) + " k";
    return "$" + Math.round(v);
  };
  const fmtMin = m => {
    if (!isFinite(m)) return "∞";
    if (m < 1) return "<1 min";
    if (m < 90) return m.toFixed(0) + " min";
    return (m / 60).toFixed(1) + " h";
  };
  const shareAbove = (sorted, x) => {
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m + 1; else hi = m; }
    return (sorted.length - lo) / sorted.length;
  };

  function read() {
    return { ale: +$("b-ale").value * 1e6, budget: +$("b-budget").value * 1e3, cph: +$("b-cph").value * 1000 };
  }
  function sync() {
    $("o-ale").textContent = (+$("b-ale").value).toFixed(1);
    $("o-budget").textContent = $("b-budget").value;
    $("o-cph").textContent = $("b-cph").value;
  }

  function run() {
    const p = read();
    const lambda0 = 0.8, meanLoss = p.ale / lambda0, sigma = 1.0;
    const best = K3.bestPortfolio(K3.CONTROLS, p.budget, p.ale);
    const base = Array.from(K3.mcAnnualLoss({ lambda: lambda0, meanLoss, sigma, n: 3000, seed: 7 })).sort((a, b) => a - b);
    const resid = Array.from(K3.mcAnnualLoss({ lambda: lambda0 * best.factor, meanLoss, sigma, n: 3000, seed: 7 })).sort((a, b) => a - b);
    const v95b = K3.quantile(base, 0.95), v95r = K3.quantile(resid, 0.95);
    const pAboveB = shareAbove(base, p.ale), pAboveR = shareAbove(resid, p.ale);

    $("k-ale").textContent = fmtM(p.ale);
    $("k-red").textContent = fmtM(best.reduction);
    $("k-resid").textContent = fmtM(best.residual);
    $("k-ret").textContent = "$" + best.perDollar.toFixed(2);
    $("k-cost").textContent = fmtM(best.spend);
    $("k-v95").textContent = fmtM(v95b) + " → " + fmtM(v95r);

    $("com-summary").textContent = t("com.sum")
      .replace("{n}", best.idxs.length).replace("{ale}", fmtM(p.ale)).replace("{red}", (best.reduction / p.ale * 100).toFixed(0) + "%")
      .replace("{spend}", fmtM(best.spend)).replace("{budget}", fmtM(p.budget))
      .replace("{p1}", (pAboveB * 100).toFixed(0)).replace("{p2}", (pAboveR * 100).toFixed(0));

    // recuperación (valores por defecto del módulo 2, cambiando el costo por hora)
    const dowP = { costPerHour: p.cph, mttd: 8, contain: 4, restoreBase: 12, rehearsal: 0, immutable: 0, backupIntervalH: 24, ransomCost: 600000, seed: 11, reps: 2000 };
    const dow0 = K3.downtimeMC(dowP);
    const dow1 = K3.downtimeMC(Object.assign({}, dowP, { immutable: 1, rehearsal: 0.8, backupIntervalH: 12, mttd: 4 }));
    // SOC (valores por defecto del módulo 4)
    const socP = { alertsDay: 400, minutesPerAlert: 15, analystsOnShift: 5, shifts: 3, autoShare: 0, costAnalyst: 60000 };
    const soc0 = K3.socMetrics(socP), soc1 = K3.socMetrics(Object.assign({}, socP, { autoShare: 0.6 }));
    // proveedores
    const supP = { n: 40, criticalShare: 0.15, processes: 6, cascade: 0.25, seed: 21, reps: 600, pCrit: 0.05, pHigh: 0.03, pMed: 0.012, audits: 0, redundancy: 0 };
    const sup0 = K3.supplierMC(supP);
    const sup1 = K3.supplierMC(Object.assign({}, supP, { audits: 1, redundancy: 1 }));

    const rows = [
      [t("nav.rec"), "recuperacion.html", t("com.ops.rec0").replace("{d}", (dow0.p90Down / 24).toFixed(1)).replace("{p}", fmtM(dow0.p95Loss)),
        t("com.ops.rec1").replace("{p}", fmtM(dow1.p95Loss)), t("com.msg.rec").replace("{h}", fmtM(dow0.p90Down * p.cph).replace("$", "$"))],
      [t("nav.sup"), "proveedores.html", t("com.ops.sup0").replace("{p}", (sup0.probAny * 100).toFixed(0) + "%"),
        t("com.ops.sup1").replace("{p}", (sup1.probAny * 100).toFixed(0) + "%"), t("com.msg.sup")],
      [t("nav.soc"), "soc.html", t("com.ops.soc0").replace("{w}", fmtMin(soc0.wqMin)),
        t("com.ops.soc1").replace("{w}", fmtMin(soc1.wqMin)), t("com.msg.soc")],
      [t("nav.inv"), "inversion.html", t("com.ops.inv0").replace("{r}", fmtM(best.residual)),
        t("com.ops.inv1").replace("{n}", best.idxs.length), t("com.msg.inv")]
    ];
    $("tbl-ops").querySelector("tbody").innerHTML = rows.map(r =>
      "<tr><td><a href=\"" + r[1] + "\">" + r[0] + "</a></td><td>" + r[2] + "</td><td>" + r[3] + "</td><td>" + r[4] + "</td></tr>"
    ).join("");

    $("status").textContent = t("com.status").replace("{seed}", 7);
    last = { p, best, v95b, v95r, pAboveB, pAboveR, dow0, dow1, soc0, soc1, sup0, sup1 };
  }

  function exportJSON() {
    if (!last) return;
    const L = last;
    const out = {
      generated: new Date().toISOString(),
      inputs: { expectedAnnualLoss_usd: L.p.ale, budget_usd: L.p.budget, costPerHourDown_usd: L.p.cph },
      portfolio: {
        controls: L.best.idxs.map(i => K3.CONTROLS[i].id),
        spend_usd: Math.round(L.best.spend), reduction_usd: Math.round(L.best.reduction),
        residual_usd: Math.round(L.best.residual), return_per_dollar: +L.best.perDollar.toFixed(2),
        var95_base_usd: Math.round(L.v95b), var95_residual_usd: Math.round(L.v95r),
        prob_exceed_ale_base: +L.pAboveB.toFixed(3), prob_exceed_ale_residual: +L.pAboveR.toFixed(3)
      },
      recovery: { p95_loss_today_usd: Math.round(L.dow0.p95Loss), p95_loss_improved_usd: Math.round(L.dow1.p95Loss), downtime_p90_days_today: +(L.dow0.p90Down / 24).toFixed(1) },
      suppliers: { prob_stoppage_today: +L.sup0.probAny.toFixed(3), prob_stoppage_audits_redundancy: +L.sup1.probAny.toFixed(3) },
      soc: { wait_minutes_today: L.soc0.stable ? +L.soc0.wqMin.toFixed(1) : null, wait_minutes_auto60: L.soc1.stable ? +L.soc1.wqMin.toFixed(1) : null },
      assumptions: "Educational model: lognormal severity (sigma 1.0), Poisson frequency (lambda 0.8), illustrative control costs and reductions"
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "kolm3na-comite.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  $("btn-run").addEventListener("click", run);
  $("btn-json").addEventListener("click", exportJSON);
  $("btn-print").addEventListener("click", () => window.print());
  ["b-ale", "b-budget", "b-cph"].forEach(id => $(id).addEventListener("input", () => { sync(); run(); }));
  document.addEventListener("k3:lang", () => { sync(); run(); });

  K3i18n.apply();
  document.querySelectorAll(".langsw button").forEach(b => b.addEventListener("click", () => K3i18n.setLang(b.dataset.lang)));
  sync();
  run();
})();
