/**
 * _engine/study/scheduler.js
 *
 * One spaced-repetition scheduler for every study mode. Pure functions, no storage, no DOM.
 * Browser: window.COSYStudy.scheduler. Node: require().
 *
 * State per card (all times are ms since epoch, intervals are days):
 *   box        0-5 mastery, the same scale as _engine/progress.js so the dashboard keeps working
 *   ease       SM-2 style multiplier, 1.3 .. 4
 *   interval   current interval in days (0 while relearning)
 *   due        next review time
 *   reps       consecutive successful reviews (reset by "again")
 *   lapses     times a learned card was forgotten
 *   seen, correct, wrong   counters; seen === 0 means "new"
 *   starred    learner's own flag, kept here so it syncs with the rest
 *   updated    last change, used for last-write-wins when merging devices
 *
 * Grades: "again" (forgot), "hard", "good", "easy" - the same four buttons Anki and Knowt use.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.COSYStudy = root.COSYStudy || {}; root.COSYStudy.scheduler = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN = 60000, DAY = 86400000;
  var MAX_BOX = 5, MAX_INTERVAL = 365, MIN_EASE = 1.3, MAX_EASE = 4, RELEARN_MS = 10 * MIN;
  var GRADES = ['again', 'hard', 'good', 'easy'];

  function round2(n) { return Math.round(n * 100) / 100; }

  function newState(id) {
    return {
      id: id, box: 0, ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0,
      correct: 0, wrong: 0, seen: 0, last: 0, starred: false, updated: 0
    };
  }

  /** Apply one grade. Returns a new state object; the input is never mutated. */
  function review(prev, grade, now) {
    if (GRADES.indexOf(grade) < 0) throw new Error('Unknown grade: ' + grade);
    var s = Object.assign(newState(prev && prev.id), prev || {});
    var t = now == null ? Date.now() : now;
    var before = s.interval || 0;

    s.seen += 1; s.last = t; s.updated = t;

    if (grade === 'again') {
      s.wrong += 1;
      if (s.reps > 0) s.lapses += 1;
      s.reps = 0;
      s.box = Math.max(0, s.box - 1);
      s.ease = Math.max(MIN_EASE, round2(s.ease - 0.2));
      s.interval = 0;
      s.due = t + RELEARN_MS;
      return s;
    }

    s.correct += 1; s.reps += 1;
    var days;
    if (grade === 'hard') {
      days = Math.max(1, Math.round(Math.max(before, 1) * 1.2));
      s.ease = Math.max(MIN_EASE, round2(s.ease - 0.15));
      s.box = Math.max(1, s.box);
    } else if (grade === 'good') {
      days = s.reps === 1 ? 1 : (s.reps === 2 ? 3 : Math.round(before * s.ease));
      days = Math.max(days, before + 1);
      s.box = Math.min(MAX_BOX, s.box + 1);
    } else { // easy
      days = Math.max(Math.round(Math.max(before, 1) * s.ease * 1.3), s.reps === 1 ? 4 : before + 2);
      s.ease = Math.min(MAX_EASE, round2(s.ease + 0.15));
      s.box = Math.min(MAX_BOX, s.box + 2);
    }
    s.interval = Math.min(MAX_INTERVAL, days);
    s.due = t + s.interval * DAY;
    return s;
  }

  /** Time until the next review for each grade, in ms. Used for the button labels. */
  function previewIntervals(state, now) {
    var t = now == null ? Date.now() : now, out = {};
    GRADES.forEach(function (g) { out[g] = review(state || newState(), g, t).due - t; });
    return out;
  }

  /** 600000 -> "10m", 90000000 -> "1d", 3 days -> "3d", 60 days -> "2mo". */
  function formatInterval(ms) {
    var m = Math.max(1, Math.round(ms / MIN));
    if (m < 60) return m + 'm';
    var h = Math.round(ms / (60 * MIN));
    if (h < 24) return h + 'h';
    var d = Math.round(ms / DAY);
    if (d < 30) return d + 'd';
    if (d < 365) return Math.round(d / 30) + 'mo';
    return '1y';
  }

  function isNew(state) { return !state || !state.seen; }
  function isDue(state, now) { return !!state && state.seen > 0 && state.due <= (now == null ? Date.now() : now); }

  /** new | learning (box 0-1) | reviewing (2-3) | mastered (4-5) */
  function bucket(state) {
    if (isNew(state)) return 'new';
    if (state.box <= 1) return 'learning';
    if (state.box <= 3) return 'reviewing';
    return 'mastered';
  }

  /**
   * Pick what to review: overdue cards first (most overdue first), then up to `newLimit` new cards.
   *   cards: card objects (need .id); states: { id: state }
   * Returns { due, fresh, queue } where queue = due.concat(fresh) capped at `limit` overall.
   */
  function selectDue(cards, states, now, opts) {
    opts = opts || {};
    var t = now == null ? Date.now() : now;
    var newLimit = opts.newLimit == null ? 10 : opts.newLimit;
    var limit = opts.limit == null ? 50 : opts.limit;
    var rng = opts.rng || Math.random;
    states = states || {};

    var due = cards.filter(function (c) { return isDue(states[c.id], t); })
      .sort(function (a, b) { return states[a.id].due - states[b.id].due; });
    var fresh = cards.filter(function (c) { return isNew(states[c.id]); });
    // light shuffle so new cards do not always come in deck order
    for (var i = fresh.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), x = fresh[i]; fresh[i] = fresh[j]; fresh[j] = x;
    }
    var dueTaken = due.slice(0, limit);
    var freshTaken = fresh.slice(0, Math.max(0, Math.min(newLimit, limit - dueTaken.length)));
    return { due: dueTaken, fresh: freshTaken, queue: dueTaken.concat(freshTaken), dueTotal: due.length, freshTotal: fresh.length };
  }

  /** Counts per bucket plus how many are due now. */
  function stats(cards, states, now) {
    var t = now == null ? Date.now() : now;
    var out = { total: cards.length, new: 0, learning: 0, reviewing: 0, mastered: 0, due: 0, starred: 0 };
    states = states || {};
    cards.forEach(function (c) {
      var st = states[c.id];
      out[bucket(st)] += 1;
      if (isDue(st, t)) out.due += 1;
      if (st && st.starred) out.starred += 1;
    });
    return out;
  }

  return {
    GRADES: GRADES, MAX_BOX: MAX_BOX, DAY: DAY, MIN: MIN,
    newState: newState, review: review, previewIntervals: previewIntervals, formatInterval: formatInterval,
    isNew: isNew, isDue: isDue, bucket: bucket, selectDue: selectDue, stats: stats
  };
});
