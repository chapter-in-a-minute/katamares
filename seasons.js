/* Coptic Orthodox Easter (Julian computus, shown in Gregorian) and season ranges. Valid 1900-2099. */
(function (root) {
  'use strict';
  const C = root.Copt || (typeof require !== 'undefined' ? require('./coptic.js') : null);
  function easterDay(gy) {                       // day number of Coptic Easter in Gregorian year gy
    const a = gy % 4, b = gy % 7, c = gy % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const jm = Math.floor((d + e + 114) / 31), jd = ((d + e + 114) % 31) + 1;   // Julian month/day
    // Julian date -> Gregorian day number: add 13 days (1900-2099)
    return C.gToDay(gy, jm, jd) + 13;
  }
  /* Season of a Gregorian date: returns {key,label,week?} or null. Rules follow the Coptic church year:
     Jonah's fast Easter-69..-67; Great Lent Easter-55..-9 (preparation Sat/Sun -57,-56 are feasts); Holy Week -7..-1;
     Pentecost season Easter..Easter+49; Apostles' fast Easter+50 .. 4 Abib; Nativity fast 16 Hatour .. 6 Jan; Kiahk = month 4. */
  function season(gy, gm, gd) {
    const n = C.gToDay(gy, gm, gd), c = C.dayToC(n);
    const out = [];
    for (const y of [gy - 1, gy]) {
      const e = easterDay(y), k = n - e;
      if (k >= -69 && k <= -67) out.push({ key: 'jonah', label: 'صوم يونان (نينوى)' });
      else if (k === -66) out.push({ key: 'jonah', label: 'فصح يونان' });
      else if (k >= -55 && k <= -9) out.push({ key: 'lent', label: 'الصوم الكبير', week: Math.floor((k + 55) / 7) + 1 });
      else if (k >= -7 && k <= -1) out.push({ key: 'holy', label: 'أسبوع البصخة' });
      else if (k === 0) out.push({ key: 'easter', label: 'عيد القيامة' });
      else if (k >= 1 && k <= 49) out.push({ key: 'pent', label: 'الخمسين المقدسة', week: Math.floor((k - 1) / 7) + 1 });
      else if (k >= 50 && n < C.cToDay(C.dayToC(e).y, 11, 5)) out.push({ key: 'apostles', label: 'صوم الرسل' });
    }
    if (c.m === 4) out.push({ key: 'kiahk', label: 'شهر كيهك' });
    if ((c.m === 3 && c.d >= 16) || (c.m === 4 && c.d <= 28)) out.push({ key: 'nativity', label: 'صوم الميلاد' });
    return out;
  }
  const api = { easterDay, season };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Seasons = api;
})(typeof self !== 'undefined' ? self : this);
