/**
 * Accent- and final-sigma-insensitive folding for Greek lookups.
 * Learners often type Greek without tonos or with a final sigma, so search must
 * compare the folded form while still displaying the original spelling.
 */
(function () {
  'use strict';

  function fold(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/ς/g, 'σ')
      .trim();
  }

  window.COSYGreekSearch = {
    fold,
    includes: (text, query) => fold(text).includes(fold(query)),
    startsWith: (text, query) => fold(text).startsWith(fold(query))
  };
})();
