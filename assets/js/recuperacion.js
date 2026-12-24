/* kolm3na-sim2 · Módulo 2: tiempo de recuperación */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const t = k => K3i18n.t(k);
  const REPS = 3000;
  let last = null;

  const fmtM = v => {
    const a = Math.abs(v);
    if (a >= 1e6) return "$" + (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + " M";
    if (a >= 1e3) return "$" + Math.round(v / 1e3) + " k";
    return "$" + Math.round(v);
  };
  const fmtH = h => (h >= 48 ? h.toFixed(0) + " h (" + (h / 24).toFixed(1) + " d)" : h.toFixed(1) + " h");
  const pct = (x, d) => (x * 100).toFixed(d == null ? 0 : d) + "%";

  function read() {
    return {
      costPerHour: +$("r-cost").value * 1000, mttd: +$("r-mttd").value, contain: +$("r-contain").value,
      restoreBase: +$("r-restore").value, rehearsal: +$("r-rehearsal").value / 100, immutable: +$("r-immutable").value,
      backupIntervalH: +$("r-interval").value, ransomCost: +$("r-ransom").value * 1000, seed: +$("r-seed").value | 0, reps: REPS
    };
  }
  function sync() {
    $("o-cost").textContent = $("r-cost").value;
    $("o-mttd").textContent = $("r-mttd").value;
    $("o-contain").textContent = $("r-contain").value;
    $("o-restore").textContent = $("r-restore").value;
    $("o-rehearsal").textContent = $("r-rehearsal").value + "%";
    $("o-interval").textContent = $("r-interval").value;
    $("o-ransom").textContent = $("r-ransom").value;
    $("o-seed").textContent = $("r-seed").value;
  }

  function run() {
    const p = read();
    const base = K3.downtimeMC(p);
    const imp = K3.downtimeMC(Object.assign({}, p, {
      immutable: 1, rehearsal: 0.8, backupIntervalH: Math.min(12, p.backupIntervalH), mttd: Math.max(1, p.mttd / 2)
    }));

    $("m-mean").textContent = fmtM(base.meanLoss);
    $("m-p95").textContent = fmtM(base.p95Loss);
    $("m-down").textContent = fmtH(base.meanDown);
    $("m-p90d").textContent = fmtH(base.p90Down);
    $("m-pok").textContent = pct(base.pOk);
    $("m-pay").textContent = pct(base.pPay);

    const hi = Math.max(base.p95Loss * 1.5, 1e5);
    const h = K3.hist(base.losses, 30, 0, hi);
    K3Charts.histChart($("chart-loss"), {
      counts: h.counts, lo: 0, hi: hi, color: K3Charts.colors().accent || "#e0a83a",
      fmt: fmtM, marker: base.p95Loss, markerLabel: "p95 " + fmtM(base.p95Loss), xLabel: t("rec.c.x")
    });

    const rows = [
      ["rec.th.mean", base.meanLoss, imp.meanLoss, fmtM],
      ["rec.th.p95", base.p95Loss, imp.p95Loss, fmtM],
      ["rec.th.down", base.meanDown, imp.meanDown, fmtH],
      ["rec.th.p90d", base.p90Down, imp.p90Down, fmtH],
      ["rec.th.pok", base.pOk, imp.pOk, v => pct(v)],
      ["rec.th.pay", base.pPay, imp.pPay, v => pct(v)]
    ];
    $("tbl-cmp").querySelector("tbody").innerHTML = rows.map(r => {
      const a = r[1], b = r[2], f = r[3];
      let delta;
      if (r[0] === "rec.th.pok") delta = "+" + ((b - a) * 100).toFixed(0) + " pt";
      else if (a > 1e-9) delta = ((b - a) / a * 100).toFixed(0) + "%";
      else delta = "—";
      const good = (r[0] === "rec.th.pok") ? b >= a : b <= a;
      return "<tr><td>" + t(r[0]) + "</td><td class=\"num\">" + f(a) + "</td><td class=\"num\">" + f(b) + "</td><td class=\"num\" style=\"color:" + (good ? "var(--ok)" : "var(--warn)") + "\">" + delta + "</td></tr>";
    }).join("");

    $("status").textContent = t("rec.status").replace("{n}", REPS).replace("{seed}", p.seed);
    last = { p, base, imp };
  }

  function preset(name) {
    const P = {
      weak: [25, 8, 4, 12, 0, 0, 24, 600, 11],
      solid: [25, 8, 4, 12, 80, 1, 12, 600, 11],
      fast: [25, 2, 2, 12, 0, 0, 24, 600, 11],
      reg: [60, 4, 2, 8, 80, 1, 6, 1500, 11]
    }[name];
    if (!P) return;
    $("r-cost").value = P[0]; $("r-mttd").value = P[1]; $("r-contain").value = P[2]; $("r-restore").value = P[3];
    $("r-rehearsal").value = P[4]; $("r-immutable").value = P[5]; $("r-interval").value = P[6];
    $("r-ransom").value = P[7]; $("r-seed").value = P[8];
    sync(); run();
  }

  function csv() {
    if (!last) return;
    const rows = [[t("rec.th.metric"), t("rec.th.cur"), t("rec.th.imp")],
      [t("rec.th.mean"), Math.round(last.base.meanLoss), Math.round(last.imp.meanLoss)],
      [t("rec.th.p95"), Math.round(last.base.p95Loss), Math.round(last.imp.p95Loss)],
      [t("rec.th.down"), +last.base.meanDown.toFixed(1), +last.imp.meanDown.toFixed(1)],
      [t("rec.th.p90d"), +last.base.p90Down.toFixed(1), +last.imp.p90Down.toFixed(1)],
      [t("rec.th.pok"), +last.base.pOk.toFixed(3), +last.imp.pOk.toFixed(3)],
      [t("rec.th.pay"), +last.base.pPay.toFixed(3), +last.imp.pPay.toFixed(3)]];
    K3Charts.downloadCSV("kolm3na-recuperacion.csv", rows);
  }

  $("btn-run").addEventListener("click", run);
  $("btn-csv").addEventListener("click", csv);
  $("btn-png").addEventListener("click", () => K3Charts.downloadPNG($("chart-loss"), "kolm3na-recuperacion.png"));
  document.querySelectorAll("button.preset").forEach(b => b.addEventListener("click", () => preset(b.dataset.preset)));
  ["r-cost", "r-mttd", "r-contain", "r-restore", "r-rehearsal", "r-immutable", "r-interval", "r-ransom", "r-seed"].forEach(id => {
    $(id).addEventListener("input", () => { sync(); run(); });
    $(id).addEventListener("change", () => { sync(); run(); });
  });
  document.addEventListener("k3:lang", () => { sync(); run(); });

  K3i18n.apply();
  document.querySelectorAll(".langsw button").forEach(b => b.addEventListener("click", () => K3i18n.setLang(b.dataset.lang)));
  sync();
  run();
})();
