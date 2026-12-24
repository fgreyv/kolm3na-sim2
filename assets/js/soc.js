/* kolm3na-sim2 · Módulo 4: capacidad del SOC (cola M/M/c) */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = k => K3i18n.t(k);
  const CAP = 240; // tope del gráfico en minutos: más allá = cola saturada
  let last = null;

  const fmtMin = m => {
    if (!isFinite(m)) return "∞";
    if (m < 1) return "<1 min";
    if (m < 90) return m.toFixed(0) + " min";
    return (m / 60).toFixed(1) + " h";
  };
  const fmtM = v => "$" + Math.round(v / 1000) + " k";

  function read() {
    return {
      alertsDay: +$("c-alerts").value, minutesPerAlert: +$("c-min").value,
      analystsOnShift: +$("c-analysts").value, shifts: +$("c-shifts").value,
      autoShare: +$("c-auto").value / 100, costAnalyst: +$("c-cost").value * 1000
    };
  }
  function sync() {
    $("o-alerts").textContent = $("c-alerts").value;
    $("o-min").textContent = $("c-min").value;
    $("o-analysts").textContent = $("c-analysts").value;
    $("o-auto").textContent = $("c-auto").value + "%";
    $("o-cost").textContent = $("c-cost").value;
  }

  function run() {
    const p = read();
    const m = K3.socMetrics(p);
    $("m-rho").textContent = (m.rho * 100).toFixed(0) + "%";
    $("m-wait").textContent = m.stable ? fmtMin(m.wqMin) : t("soc.sat");
    $("m-mttr").textContent = m.stable ? fmtMin(m.mttrMin) : t("soc.sat");
    $("m-backlog").textContent = m.stable ? m.backlogDay.toFixed(1) : "∞";
    $("m-cost").textContent = fmtM(m.cost);
    $("m-per").textContent = Math.round(m.perAnalyst);

    // barras: espera según analistas por turno (1..12)
    const n = 12, labels = [], vals = [];
    for (let c = 1; c <= n; c++) {
      const q = K3.socMetrics(Object.assign({}, p, { analystsOnShift: c }));
      labels.push(String(c));
      vals.push(q.stable ? Math.min(CAP, q.wqMin) : CAP);
    }
    K3Charts.barChart($("chart-analysts"), {
      labels, values: vals, color: K3Charts.colors().accent || "#e0a83a",
      yMax: CAP, highlight: Math.min(n, Math.max(1, p.analystsOnShift)) - 1
    });

    // comparativa hoy vs automatización 60%
    const autoP = Object.assign({}, p, { autoShare: 0.6 });
    const mAuto = K3.socMetrics(autoP);
    const w0 = m.stable ? Math.min(CAP, m.wqMin) : CAP;
    const w1 = mAuto.stable ? Math.min(CAP, mAuto.wqMin) : CAP;
    K3Charts.barChart($("chart-auto"), {
      labels: [t("soc.c.today"), t("soc.c.auto")], values: [w0, w1],
      color: K3Charts.colors().ok || "#47c07a", yMax: CAP
    });

    $("status").textContent = m.stable
      ? t("soc.status.ok").replace("{rho}", (m.rho * 100).toFixed(0)).replace("{n}", m.analysts)
      : t("soc.status.sat").replace("{rho}", (m.rho * 100).toFixed(0));
    last = { p, m, mAuto, curve: { labels, vals } };
  }

  function preset(name) {
    const P = {
      lean: [400, 15, 4, 3, 0, 60],
      sized: [400, 15, 6, 3, 0, 60],
      auto: [400, 15, 5, 3, 60, 60],
      noise: [1200, 20, 6, 3, 0, 60]
    }[name];
    if (!P) return;
    $("c-alerts").value = P[0]; $("c-min").value = P[1]; $("c-analysts").value = P[2];
    $("c-shifts").value = P[3]; $("c-auto").value = P[4]; $("c-cost").value = P[5];
    sync(); run();
  }

  function csv() {
    if (!last) return;
    const rows = [[t("soc.th.k"), t("soc.th.v")],
      ["alertsDay", last.p.alertsDay], ["minutesPerAlert", last.p.minutesPerAlert],
      ["analystsOnShift", last.p.analystsOnShift], ["shifts", last.p.shifts],
      ["autoShare", last.p.autoShare], ["costAnalyst", last.p.costAnalyst],
      [], [t("soc.m.rho"), (last.m.rho * 100).toFixed(1) + "%"],
      [t("soc.m.wait"), last.m.stable ? last.m.wqMin.toFixed(1) : "saturated"],
      [t("soc.m.mttr"), last.m.stable ? last.m.mttrMin.toFixed(1) : "saturated"],
      [t("soc.m.backlog"), last.m.stable ? last.m.backlogDay.toFixed(1) : "inf"],
      [t("soc.m.cost"), last.m.cost],
      [], ["analystsPerShift", t("soc.th.wait")]];
    last.curve.labels.forEach((l, i) => rows.push([l, last.curve.vals[i].toFixed(1)]));
    K3Charts.downloadCSV("kolm3na-soc.csv", rows);
  }

  $("btn-run").addEventListener("click", run);
  $("btn-csv").addEventListener("click", csv);
  $("btn-png").addEventListener("click", () => K3Charts.downloadPNG($("chart-analysts"), "kolm3na-soc.png"));
  document.querySelectorAll("button.preset").forEach(b => b.addEventListener("click", () => preset(b.dataset.preset)));
  ["c-alerts", "c-min", "c-analysts", "c-auto", "c-cost", "c-shifts"].forEach(id => {
    $(id).addEventListener("input", () => { sync(); run(); });
    $(id).addEventListener("change", () => { sync(); run(); });
  });
  document.addEventListener("k3:lang", () => { sync(); run(); });

  K3i18n.apply();
  document.querySelectorAll(".langsw button").forEach(b => b.addEventListener("click", () => K3i18n.setLang(b.dataset.lang)));
  sync();
  run();
})();
