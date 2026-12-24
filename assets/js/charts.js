/* kolm3na-sim2 · gráficos en canvas y exportación (sin dependencias) */
(function (root) {
  "use strict";
  function colors() {
    const cs = getComputedStyle(document.documentElement);
    const g = n => (cs.getPropertyValue(n) || "").trim();
    return { text: g("--text") || "#222", muted: g("--muted") || "#666", line: g("--line") || "#ccc",
             panel: g("--panel") || "#fff", bg: g("--bg") || "#fff" };
  }
  function prep(canvas) {
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const w = Math.max(200, canvas.clientWidth || 640);
    const h = Math.max(120, canvas.clientHeight || 280);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h, c: colors() };
  }
  function fmt(v, max) {
    if (!isFinite(v)) return "–";
    if (max !== undefined && max <= 1.5) return v.toFixed(2);
    if (Math.abs(v) >= 100) return v.toFixed(0);
    return (Math.round(v * 100) / 100).toString();
  }

  function lineChart(canvas, opts) {
    const { ctx, w, h, c } = prep(canvas);
    const series = opts.series.filter(s => s.values && s.values.length);
    ctx.clearRect(0, 0, w, h);
    const pad = { l: 46, r: 14, t: 22, b: 30 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const all = series.flatMap(s => s.values);
    let yMax = opts.yMax != null ? opts.yMax : Math.max(1, ...all);
    if (opts.yMax == null) yMax = niceCeil(yMax);
    const yMin = opts.yMin != null ? opts.yMin : 0;
    let maxLen = 1;
    series.forEach(s => { maxLen = Math.max(maxLen, s.values.length); });
    const xv = opts.xValues && opts.xValues.length ? opts.xValues : Array.from({ length: maxLen }, (_, i) => i);
    const xMin = xv[0], xMax = xv[xv.length - 1] || 1;
    const xOf = v => pad.l + (pw * (v - xMin)) / ((xMax - xMin) || 1);
    const yOf = v => pad.t + ph - (ph * (v - yMin)) / (yMax - yMin || 1);
    // grid
    ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.lineWidth = 1;
    ctx.font = "11px system-ui, sans-serif";
    for (let k = 0; k <= 4; k++) {
      const v = yMin + ((yMax - yMin) * k) / 4;
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(fmt(v, yMax), pad.l - 6, y);
    }
    // x ticks
    const xt = 5;
    for (let k = 0; k <= xt; k++) {
      const v = xMin + ((xMax - xMin) * k) / xt;
      const x = xOf(v);
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(opts.xFormat ? opts.xFormat(v) : fmt(v), x, h - pad.b + 6);
    }
    if (opts.xLabel) {
      ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText(opts.xLabel, w - pad.r, h - 4);
    }
    // series
    series.forEach(s => {
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2;
      ctx.beginPath();
      s.values.forEach((v, i) => {
        const x = xOf(xv[i]), y = yOf(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      if (s.dots) {
        ctx.fillStyle = s.color;
        s.values.forEach((v, i) => {
          ctx.beginPath(); ctx.arc(xOf(xv[i]), yOf(v), 2.5, 0, Math.PI * 2); ctx.fill();
        });
      }
    });
    if (opts.marker && isFinite(opts.marker.x)) {
      const x = xOf(opts.marker.x);
      ctx.strokeStyle = opts.marker.color || c.muted; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, h - pad.b); ctx.stroke(); ctx.setLineDash([]);
      if (opts.marker.label) {
        ctx.fillStyle = opts.marker.color || c.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(opts.marker.label, Math.min(x + 5, w - 120), pad.t + 2);
      }
    }
    // legend
    if (series.length > 1) {
      let lx = pad.l + 4;
      series.forEach(s => {
        ctx.fillStyle = s.color; ctx.fillRect(lx, 6, 10, 10);
        ctx.fillStyle = c.text; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(s.name || "", lx + 14, 11);
        lx += 14 + ctx.measureText(s.name || "").width + 14;
      });
    }
  }
  function niceCeil(v) {
    if (v <= 1) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return Math.ceil(v / p * 2) / 2 * p;
  }


  function barChart(canvas, opts) {
    const { ctx, w, h, c } = prep(canvas);
    ctx.clearRect(0, 0, w, h);
    const labels = opts.labels, values = opts.values;
    const pad = { l: 46, r: 14, t: 22, b: 34 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const yMax = niceCeil(opts.yMax != null ? opts.yMax : Math.max(1, ...values));
    ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.lineWidth = 1;
    ctx.font = "11px system-ui, sans-serif";
    for (let k = 0; k <= 4; k++) {
      const v = (yMax * k) / 4, y = pad.t + ph - (ph * v) / yMax;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(fmt(v, yMax), pad.l - 6, y);
    }
    const n = values.length, gap = pw / n, bw = Math.max(8, gap * 0.6);
    values.forEach((v, i) => {
      const x = pad.l + i * gap + (gap - bw) / 2;
      const y = pad.t + ph - (ph * v) / yMax;
      ctx.fillStyle = opts.color || c.text;
      ctx.globalAlpha = i === (opts.highlight == null ? -1 : opts.highlight) ? 1 : 0.75;
      ctx.fillRect(x, y, bw, pad.t + ph - y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.text; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText(fmt(v), x + bw / 2, y - 3);
      ctx.fillStyle = c.muted; ctx.textBaseline = "top";
      ctx.fillText(labels[i] || "", x + bw / 2, h - pad.b + 6);
    });
  }


  /* Histograma: counts por bin, con rango [lo, hi] y marca opcional (p. ej. p95) */
  function histChart(canvas, opts) {
    const { ctx, w, h, c } = prep(canvas);
    const counts = opts.counts, bins = counts.length;
    ctx.clearRect(0, 0, w, h);
    const pad = { l: 40, r: 14, t: 22, b: 32 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const yMax = niceCeil(Math.max(1, ...counts));
    ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.lineWidth = 1; ctx.font = "11px system-ui, sans-serif";
    for (let k = 0; k <= 3; k++) {
      const y = pad.t + ph - (ph * k) / 3;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(String(Math.round((yMax * k) / 3)), pad.l - 6, y);
    }
    const bw = pw / bins;
    counts.forEach((v, i) => {
      const x = pad.l + i * bw + 0.5, bh = (ph * v) / yMax;
      ctx.fillStyle = opts.color || c.text;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x, pad.t + ph - bh, Math.max(1, bw - 1), bh);
      ctx.globalAlpha = 1;
    });
    ctx.fillStyle = c.muted; ctx.textBaseline = "top";
    const lab = (v) => opts.fmt ? opts.fmt(v) : fmt(v, yMax);
    ctx.textAlign = "left"; ctx.fillText(lab(opts.lo), pad.l, h - pad.b + 6);
    ctx.textAlign = "center"; ctx.fillText(lab((opts.lo + opts.hi) / 2), pad.l + pw / 2, h - pad.b + 6);
    ctx.textAlign = "right"; ctx.fillText(lab(opts.hi), w - pad.r, h - pad.b + 6);
    if (opts.marker != null && isFinite(opts.marker) && opts.hi > opts.lo) {
      const x = pad.l + pw * Math.min(1, Math.max(0, (opts.marker - opts.lo) / (opts.hi - opts.lo)));
      ctx.strokeStyle = opts.markerColor || c.text; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, h - pad.b); ctx.stroke(); ctx.setLineDash([]);
      if (opts.markerLabel) {
        ctx.fillStyle = opts.markerColor || c.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(opts.markerLabel, Math.min(x + 5, w - 110), pad.t + 2);
      }
    }
    if (opts.xLabel) { ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillText(opts.xLabel, w - pad.r, h - 4); }
  }

  function downloadPNG(canvas, filename) {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function downloadCSV(filename, rows) {
    const text = "\uFEFF" + rows.map(r => r.map(cell => {
      const s = String(cell == null ? "" : cell);
      return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(";")).join("\r\n");
    const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  root.K3Charts = { lineChart, barChart, histChart, downloadPNG, downloadCSV, prep, colors };
})(window);
