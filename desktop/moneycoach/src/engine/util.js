// src/engine/util.js
// Shared helpers for the MoneyCoach engines. Works as a CommonJS module (tests)
// and as a browser global `MCUtil` (Electron renderer, loaded with a <script> tag).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MCUtil = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SYMBOLS = { ZMW: 'K', USD: '$', EUR: '€', GBP: '£', ZAR: 'R', BWP: 'P', KES: 'KSh ', TZS: 'TSh ', NGN: '₦', MWK: 'MK', AED: 'AED ', CAD: 'C$', AUD: 'A$' };

  function round2(x) { return Math.round((Number(x) + Number.EPSILON) * 100) / 100; }
  function round1(x) { return Math.round((Number(x) + Number.EPSILON) * 10) / 10; }

  function fmtMoney(amount, currency) {
    const n = Number(amount) || 0;
    const sym = SYMBOLS[currency] !== undefined ? SYMBOLS[currency] : (currency ? currency + ' ' : '');
    const abs = Math.abs(n);
    const whole = Math.abs(abs - Math.round(abs)) < 0.005;
    const body = abs.toLocaleString('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    });
    return (n < 0 ? '-' : '') + sym + body;
  }

  // 'YYYY-MM' + n months -> 'YYYY-MM'
  function addMonths(ym, n) {
    const [y, m] = String(ym).split('-').map(Number);
    const idx = y * 12 + (m - 1) + n;
    const ny = Math.floor(idx / 12);
    const nm = (idx % 12) + 1;
    return `${ny}-${String(nm).padStart(2, '0')}`;
  }

  function currentMonth(date) {
    const d = date || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function nextMonth(date) { return addMonths(currentMonth(date), 1); }

  function monthLabel(ym) {
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [y, m] = String(ym).split('-').map(Number);
    if (!y || !m) return String(ym);
    return `${names[m - 1]} ${y}`;
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function num(x, fallback) {
    const n = Number(x);
    return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  return { SYMBOLS, round2, round1, fmtMoney, addMonths, currentMonth, nextMonth, monthLabel, uid, num };
});
