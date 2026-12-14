// src/charts.js — tiny dependency-free SVG charts (works offline)
(function (root) {
  'use strict';

  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function fmtShort(n) {
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(Math.round(n));
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p;
  }

  // series: [{ name, color, values: [number] }], labels: [string]
  function lineChart(series, labels, opts) {
    const o = opts || {};
    const W = o.width || 760, H = o.height || 260, P = { l: 52, r: 30, t: 14, b: 30 };
    const n = Math.max(2, ...series.map((s) => s.values.length));
    const maxV = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
    const x = (i) => P.l + (i / (n - 1)) * (W - P.l - P.r);
    const y = (v) => P.t + (1 - v / maxV) * (H - P.t - P.b);
    let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(o.label || 'chart')}">`;
    for (let k = 0; k <= 4; k++) {
      const v = maxV * k / 4, yy = y(v);
      out += `<line x1="${P.l}" x2="${W - P.r}" y1="${yy}" y2="${yy}" stroke="#EEE7DA" />`;
      out += `<text x="${P.l - 8}" y="${yy + 4}" text-anchor="end">${fmtShort(v)}</text>`;
    }
    const every = Math.max(1, Math.ceil(n / 8));
    (labels || []).forEach((lb, i) => {
      if (i % every === 0 || i === n - 1) out += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(lb)}</text>`;
    });
    series.forEach((s, si) => {
      if (!s.values.length) return;
      const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const len = 4000;
      out += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.6}" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : `stroke-dasharray="${len}" stroke-dashoffset="${len}"`}>${s.dash ? '' : `<animate attributeName="stroke-dashoffset" from="${len}" to="0" dur="${0.9 + si * 0.15}s" fill="freeze" />`}</polyline>`;
      const last = s.values.length - 1;
      out += `<circle cx="${x(last)}" cy="${y(s.values[last])}" r="3.5" fill="${s.color}" />`;
    });
    out += '</svg>';
    const legend = `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
    return out + legend;
  }

  // Donut: parts [{ label, value, color }]
  function donut(parts, opts) {
    const o = opts || {};
    const size = o.size || 160, r = size / 2 - 14, c = 2 * Math.PI * r;
    const total = parts.reduce((s, p) => s + p.value, 0) || 1;
    let acc = 0;
    let out = `<svg class="chart" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><g transform="rotate(-90 ${size / 2} ${size / 2})">`;
    parts.forEach((p) => {
      const len = (p.value / total) * c;
      out += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="20" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-acc}" />`;
      acc += len;
    });
    out += `</g><text x="50%" y="50%" text-anchor="middle" dy="4" style="font-family:Georgia;font-size:15px;fill:#0F2E2A">${esc(o.center || '')}</text></svg>`;
    return out;
  }

  root.Charts = { lineChart, donut, fmtShort };
})(typeof self !== 'undefined' ? self : this);
