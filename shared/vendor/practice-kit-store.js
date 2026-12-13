/**
 * _engine/study/store.js
 *
 * Where study progress lives. Two tiers, one interface:
 *
 *   free      everything is kept in this browser (localStorage). No account, no network.
 *   account   the same local copy, plus a remote (Supabase) that it syncs with in the background.
 *
 * The local copy is always the one the UI reads and writes, so studying is instant and works offline.
 * A remote, when attached, only ever receives what changed (a "dirty" list) and hands back what other
 * devices changed. Conflicts are resolved per card by last write wins on `updated`.
 *
 * Remote interface (see supabase-adapter.js; tests use an in-memory fake):
 *   remote.userId
 *   pullStates(cursor)  -> Promise<{ rows: [state], cursor }>
 *   pullRecords(cursor) -> Promise<{ rows: [{ key, value, updated }], cursor }>
 *   pushStates([state]), pushRecords([{ key, value, updated }]), pushSessions([session])  -> Promise
 *
 * Browser: window.COSYStudy.store. Node: require().
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./scheduler.js'));
  else { var ns = root.COSYStudy = root.COSYStudy || {}; ns.store = factory(ns.scheduler); }
})(typeof self !== 'undefined' ? self : this, function (sched) {
  'use strict';

  var KEY = 'cosy_study_v1';
  var MAX_SESSIONS = 300;

  /* ── Storage helpers ────────────────────────────────────────── */

  function memoryStorage() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  /** localStorage when it works (private mode, blocked iframes and full quotas fall back to memory). */
  function resilientStorage(primary) {
    var mem = memoryStorage();
    return {
      getItem: function (k) { try { var v = primary.getItem(k); return v == null ? mem.getItem(k) : v; } catch (e) { return mem.getItem(k); } },
      setItem: function (k, v) { try { primary.setItem(k, v); mem.removeItem(k); } catch (e) { mem.setItem(k, v); } },
      removeItem: function (k) { try { primary.removeItem(k); } catch (e) { /* ignore */ } mem.removeItem(k); }
    };
  }

  function browserStorage() {
    try { if (typeof localStorage !== 'undefined') return resilientStorage(localStorage); } catch (e) { /* blocked */ }
    return memoryStorage();
  }

  function uuid() {
    try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* fall through */ }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function emptyBlob() {
    return {
      v: 1, owner: null, lastPull: { cards: 0, records: 0 }, legacyImported: false,
      cards: {}, records: {}, sessions: [],
      dirty: { cards: [], records: [], sessions: [] }
    };
  }

  /* ── Local store (synchronous) ──────────────────────────────── */

  function createLocalStore(opts) {
    opts = opts || {};
    var storage = opts.storage || browserStorage();
    var key = opts.key || KEY;
    var debounceMs = opts.debounceMs == null ? 250 : opts.debounceMs;
    var timer = null;
    var data = load();

    function load() {
      try {
        var raw = storage.getItem(key);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.v === 1) return Object.assign(emptyBlob(), parsed, {
            dirty: Object.assign({ cards: [], records: [], sessions: [] }, parsed.dirty || {}),
            lastPull: Object.assign({ cards: 0, records: 0 }, parsed.lastPull || {})
          });
        }
      } catch (e) { /* corrupt blob: start clean rather than break studying */ }
      return emptyBlob();
    }

    function persist() {
      timer = null;
      try { storage.setItem(key, JSON.stringify(data)); } catch (e) { /* storage full: stay in memory */ }
    }
    function touch() {
      if (debounceMs === 0) { persist(); return; }
      if (timer == null && typeof setTimeout === 'function') timer = setTimeout(persist, debounceMs);
    }
    function addDirty(kind, id) { if (data.dirty[kind].indexOf(id) < 0) data.dirty[kind].push(id); }

    return {
      getCard: function (id) { return data.cards[id] || null; },
      allCards: function () { return data.cards; },
      putCard: function (state, o) {
        data.cards[state.id] = state;
        if (!o || o.dirty !== false) addDirty('cards', state.id);
        touch();
      },
      getRecord: function (k) { return data.records[k] || null; },
      putRecord: function (k, value, updated, o) {
        data.records[k] = { value: value, updated: updated };
        if (!o || o.dirty !== false) addDirty('records', k);
        touch();
      },
      allRecords: function () { return data.records; },
      addSession: function (s, o) {
        data.sessions.push(s);
        if (data.sessions.length > MAX_SESSIONS) {
          var dropped = data.sessions.splice(0, data.sessions.length - MAX_SESSIONS);
          dropped.forEach(function (d) { var i = data.dirty.sessions.indexOf(d.id); if (i >= 0) data.dirty.sessions.splice(i, 1); });
        }
        if (!o || o.dirty !== false) addDirty('sessions', s.id);
        touch();
      },
      sessions: function () { return data.sessions; },
      dirty: function (kind) { return data.dirty[kind].slice(); },
      clearDirty: function (kind, ids) {
        var drop = {}; ids.forEach(function (i) { drop[i] = true; });
        data.dirty[kind] = data.dirty[kind].filter(function (i) { return !drop[i]; });
        touch();
      },
      markAllDirty: function () {
        data.dirty.cards = Object.keys(data.cards);
        data.dirty.records = Object.keys(data.records);
        data.dirty.sessions = data.sessions.map(function (s) { return s.id; });
        touch();
      },
      meta: function () { return { owner: data.owner, lastPull: data.lastPull, legacyImported: data.legacyImported }; },
      setMeta: function (patch) {
        if ('owner' in patch) data.owner = patch.owner;
        if (patch.lastPull) data.lastPull = Object.assign({}, data.lastPull, patch.lastPull);
        if ('legacyImported' in patch) data.legacyImported = !!patch.legacyImported;
        touch();
      },
      /** Forget everything (used when a different account signs in, or by "reset progress"). */
      reset: function () { data = emptyBlob(); persist(); },
      flush: function () { if (timer != null && typeof clearTimeout === 'function') clearTimeout(timer); persist(); }
    };
  }

  /* ── Study store ────────────────────────────────────────────── */

  function createStudyStore(opts) {
    opts = opts || {};
    var local = opts.local || createLocalStore();
    var now = opts.now || Date.now;
    var remote = null, syncing = null, syncTimer = null, listeners = {};
    var autoSyncMs = opts.autoSyncMs == null ? 3000 : opts.autoSyncMs;
    var lastSync = { at: 0, ok: null, error: null };

    function emit(name, payload) {
      (listeners[name] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) { /* listener errors never break studying */ } });
    }
    function describe(state, card) {
      if (card) { state.lang = card.lang; state.kind = card.kind; state.level = card.level || null; state.theme = card.theme || null; }
      return state;
    }
    function queueSync() {
      if (!remote || autoSyncMs < 0 || syncTimer != null || typeof setTimeout !== 'function') return;
      syncTimer = setTimeout(function () { syncTimer = null; api.sync().catch(function () { /* reported through the 'sync' event */ }); }, autoSyncMs);
    }

    var api = {
      /** 'free' (this device only) or 'account' (synced). */
      tier: function () { return remote ? 'account' : 'free'; },
      userId: function () { return remote ? remote.userId : null; },
      lastSync: function () { return Object.assign({}, lastSync); },
      on: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); return function () { listeners[name] = (listeners[name] || []).filter(function (f) { return f !== fn; }); }; },

      getState: function (id) { return local.getCard(id); },
      /** { id: state } for the given cards; missing ones are simply absent (they are "new"). */
      statesFor: function (cards) {
        var out = {};
        cards.forEach(function (c) { var s = local.getCard(c.id); if (s) out[c.id] = s; });
        return out;
      },
      starredIds: function (cards) {
        var out = new Set();
        cards.forEach(function (c) { var s = local.getCard(c.id); if (s && s.starred) out.add(c.id); });
        return out;
      },

      /** Record one grade for a card: schedule it, save locally, queue a sync. Returns the new state. */
      grade: function (card, grade) {
        var prev = local.getCard(card.id) || sched.newState(card.id);
        var next = describe(sched.review(prev, grade, now()), card);
        local.putCard(next);
        emit('change', { type: 'grade', card: card, state: next });
        queueSync();
        return next;
      },

      setStar: function (card, on) {
        var prev = local.getCard(card.id) || sched.newState(card.id);
        if (!!prev.starred === !!on) return prev;
        var next = describe(Object.assign({}, prev, { starred: !!on, updated: now() }), card);
        local.putCard(next);
        emit('change', { type: 'star', card: card, state: next });
        queueSync();
        return next;
      },

      /** Save one finished study session (kept for stats, appended to the remote history). */
      recordSession: function (s) {
        var row = Object.assign({ id: uuid(), startedAt: now(), durationMs: 0, total: 0, correct: 0, meta: {} }, s);
        local.addSession(row);
        emit('change', { type: 'session', session: row });
        queueSync();
        return row;
      },
      sessions: function () { return local.sessions(); },

      /** Best-score records such as the fastest Match time. `lowerIsBetter` for times. */
      best: function (k) { var r = local.getRecord(k); return r ? r.value : null; },
      putBest: function (k, value, lowerIsBetter) {
        var cur = local.getRecord(k);
        var better = !cur || (lowerIsBetter ? value < cur.value : value > cur.value);
        if (!better) return false;
        local.putRecord(k, value, now());
        queueSync();
        return true;
      },

      /**
       * Attach a remote (the learner logged in). Anything this device collected anonymously is
       * adopted by the account on its first sync. If a *different* account used this browser
       * before, its local copy is dropped first so one learner's progress never lands in another's.
       */
      attachRemote: function (r) {
        var meta = local.meta();
        if (meta.owner && meta.owner !== r.userId) { local.reset(); }
        else if (!meta.owner) { local.markAllDirty(); }
        local.setMeta({ owner: r.userId });
        remote = r;
        emit('tier', { tier: 'account' });
        return api;
      },
      detachRemote: function () {
        if (syncTimer != null) { clearTimeout(syncTimer); syncTimer = null; }
        remote = null;
        emit('tier', { tier: 'free' });
        return api;
      },

      /** Pull what other devices changed, merge, then push what this device changed. */
      sync: function () {
        if (!remote) return Promise.resolve({ ok: false, reason: 'free' });
        if (syncing) return syncing;
        var r = remote, merged = 0, pushed = 0;
        emit('sync', { status: 'start' });
        syncing = Promise.resolve().then(function () {
          return r.pullStates(local.meta().lastPull.cards);
        }).then(function (res) {
          res.rows.forEach(function (row) {
            var mine = local.getCard(row.id);
            if (!mine || row.updated > mine.updated) { local.putCard(row, { dirty: false }); merged += 1; }
          });
          if (res.rows.length) local.setMeta({ lastPull: { cards: res.cursor } });
          return r.pullRecords(local.meta().lastPull.records);
        }).then(function (res) {
          res.rows.forEach(function (row) {
            var mine = local.getRecord(row.key);
            if (!mine || row.updated > mine.updated) { local.putRecord(row.key, row.value, row.updated, { dirty: false }); merged += 1; }
          });
          if (res.rows.length) local.setMeta({ lastPull: { records: res.cursor } });
          var ids = local.dirty('cards');
          var states = ids.map(local.getCard).filter(Boolean);
          if (!states.length) return;
          return r.pushStates(states).then(function () { local.clearDirty('cards', ids); pushed += states.length; });
        }).then(function () {
          var keys = local.dirty('records');
          var recs = keys.map(function (k) { var v = local.getRecord(k); return v && { key: k, value: v.value, updated: v.updated }; }).filter(Boolean);
          if (!recs.length) return;
          return r.pushRecords(recs).then(function () { local.clearDirty('records', keys); pushed += recs.length; });
        }).then(function () {
          var ids = local.dirty('sessions');
          var all = local.sessions().filter(function (s) { return ids.indexOf(s.id) >= 0; });
          if (!all.length) return;
          return r.pushSessions(all).then(function () { local.clearDirty('sessions', ids); pushed += all.length; });
        }).then(function () {
          lastSync = { at: now(), ok: true, error: null };
          syncing = null;
          local.flush();
          var out = { ok: true, merged: merged, pushed: pushed };
          emit('sync', Object.assign({ status: 'done' }, out));
          return out;
        }, function (err) {
          lastSync = { at: now(), ok: false, error: String(err && err.message || err) };
          syncing = null;
          local.flush();
          emit('sync', { status: 'error', error: lastSync.error });
          return { ok: false, reason: 'error', error: lastSync.error };
        });
        return syncing;
      },

      flush: function () { local.flush(); },
      /** Wipe this device's study data (the remote copy is untouched). */
      resetLocal: function () { local.reset(); emit('change', { type: 'reset' }); },

      /**
       * One-time import of the older quiz engine's SM-2 records (cosy_srs_data) so words learned in
       * the quiz are not "new" in the study modes. Returns how many cards were imported.
       */
      importLegacy: function (legacyStorage) {
        if (local.meta().legacyImported) return 0;
        var st = legacyStorage || browserStorage(), map = null, count = 0;
        try { map = JSON.parse(st.getItem('cosy_srs_data') || 'null'); } catch (e) { map = null; }
        if (map && typeof map === 'object') {
          Object.keys(map).forEach(function (k) {
            var o = map[k];
            if (!o || !o.item || !o.item.word) return;
            var lang = String(o.lang || k.split(':')[0] || 'en').toLowerCase();
            var id = lang + ':vocab:' + String(o.item.id || o.item.word).toLowerCase();
            if (local.getCard(id)) return;
            var reps = Math.max(0, o.repetition | 0);
            var s = sched.newState(id);
            s.seen = Math.max(1, reps); s.reps = reps; s.correct = reps;
            s.box = Math.min(sched.MAX_BOX, reps);
            s.ease = Math.min(4, Math.max(1.3, Number(o.easeFactor) || 2.5));
            s.interval = Math.max(0, o.interval | 0);
            s.due = Number(o.nextReview) || 0;
            s.last = Number(o.lastReviewed) || 0;
            s.updated = s.last || now();
            s.lang = lang; s.kind = 'vocab';
            s.level = (/([ABC][12])/i.exec(String(o.level || '')) || [])[1] || null;
            s.level = s.level ? s.level.toUpperCase() : null;
            local.putCard(s);
            count += 1;
          });
        }
        local.setMeta({ legacyImported: true });
        local.flush();
        return count;
      }
    };
    return api;
  }

  return {
    KEY: KEY, uuid: uuid,
    memoryStorage: memoryStorage, resilientStorage: resilientStorage,
    createLocalStore: createLocalStore, createStudyStore: createStudyStore
  };
});
