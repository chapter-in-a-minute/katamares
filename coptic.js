/* Coptic <-> Gregorian conversion. Pure integer arithmetic on day counts. */
(function (root) {
  'use strict';
  // Day number: days since 0001-01-01 Gregorian = 1 (proleptic). Coptic epoch (1 Tout 1 AM) = 103605.
  const EPOCH = 103605;
  const MONTHS = ['توت', 'بابه', 'هاتور', 'كيهك', 'طوبه', 'أمشير', 'برمهات', 'برمودة', 'بشنس', 'بؤونة', 'أبيب', 'مسرى', 'النسيء'];
  const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const isLeap = y => y % 4 === 3;                       // Coptic leap year: Nasie has 6 days
  const monthLength = (y, m) => m < 13 ? 30 : (isLeap(y) ? 6 : 5);
  const gLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  function gToDay(y, m, d) {
    const cum = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const py = y - 1;
    return py * 365 + Math.floor(py / 4) - Math.floor(py / 100) + Math.floor(py / 400) + cum[m - 1] + (m > 2 && gLeap(y) ? 1 : 0) + d;
  }
  function dayToG(n) {
    const d0 = n - 1;
    const n400 = Math.floor(d0 / 146097), r1 = d0 - n400 * 146097;
    const n100 = Math.min(3, Math.floor(r1 / 36524)), r2 = r1 - n100 * 36524;
    const n4 = Math.floor(r2 / 1461), r3 = r2 - n4 * 1461;
    const n1 = Math.min(3, Math.floor(r3 / 365)), r4 = r3 - n1 * 365;
    const y = n400 * 400 + n100 * 100 + n4 * 4 + n1 + 1;
    const ml = [31, gLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let m = 0, r = r4; while (r >= ml[m]) { r -= ml[m]; m++; }
    return { y, m: m + 1, d: r + 1 };
  }
  const cToDay = (y, m, d) => EPOCH - 1 + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d;
  function dayToC(n) {
    const y = Math.floor((4 * (n - EPOCH) + 1463) / 1461);
    const m = Math.floor((n - cToDay(y, 1, 1)) / 30) + 1;
    return { y, m, d: n - cToDay(y, m, 1) + 1 };
  }
  const weekday = n => ((n % 7) + 7) % 7;                // 0 = Sunday (day 1 = Monday)
  function validG(y, m, d) { const ml = [31, gLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= ml[m - 1]; }
  function validC(y, m, d) { return y >= 1 && m >= 1 && m <= 13 && d >= 1 && d <= monthLength(y, m); }
  function gregorianToCoptic(y, m, d) { if (!validG(y, m, d)) return null; const n = gToDay(y, m, d); const c = dayToC(n); c.wd = weekday(n); return c; }
  function copticToGregorian(y, m, d) { if (!validC(y, m, d)) return null; const n = cToDay(y, m, d); const g = dayToG(n); g.wd = weekday(n); return g; }
  const api = { MONTHS, WEEKDAYS, isLeap, monthLength, gregorianToCoptic, copticToGregorian, validG, validC, gToDay, dayToG, cToDay, dayToC, weekday, gLeap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Copt = api;
})(typeof self !== 'undefined' ? self : this);
