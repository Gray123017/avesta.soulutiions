/* What a repayment schedule says before there is a date to say it with.
 *
 * At application time nobody knows when the money goes out — Avesta decides
 * that on approval — so a date here would be a guess printed on a document
 * somebody signs. The weeks are not a guess: a four-week loan repaid weekly
 * genuinely means the first payment falls a week after disbursement and the
 * last four weeks after, whenever that turns out to be.
 *
 * One file, loaded by both portals, because the applicant's own view of
 * their application and the staff view of the same record must not word the
 * same fact differently. Dates and weeks only; no rates, no amounts.
 */
(() => {
  'use strict';

  function avScheduleText(date, weeks) {
    if (date) return date;
    const n = parseInt(weeks, 10);
    if (!n || n < 1) return '';
    return n === 1 ? '1 week after disbursement' : n + ' weeks after disbursement';
  }

  window.avScheduleText = avScheduleText;
})();
