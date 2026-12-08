/**
 * COSYlanguages light-only theme bootstrap.
 *
 * The ecosystem no longer ships a dark palette. This module keeps the two
 * accessibility preferences that used to live here (text scale and reduced
 * motion) and pins every page to the light palette before first paint.
 */
(function () {
  'use strict';
  var TEXT_SCALE_KEY = 'cosy_accessibility_text_scale';
  var REDUCED_MOTION_KEY = 'cosy_accessibility_reduced_motion';
  var TEXT_SCALES = ['1.0', '1.15', '1.25', '1.40'];
  var LEGACY_THEME_KEYS = ['cosy.theme', 'cosy_theme', 'ce-theme'];
  var root = document.documentElement;
  var motionMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function readValue(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function applyAccessibility() {
    var scale = readValue(TEXT_SCALE_KEY);
    if (TEXT_SCALES.indexOf(scale) !== -1) root.setAttribute('data-text-scale', scale);
    else root.removeAttribute('data-text-scale');

    var motion = readValue(REDUCED_MOTION_KEY);
    var reduced = motion === 'true' || (motion !== 'false' && motionMq && motionMq.matches);
    root.setAttribute('data-reduced-motion', reduced ? 'true' : 'false');
  }

  function forceLight() {
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
    root.classList.toggle('theme-dark', false);
    if (document.body && document.body.classList) document.body.classList.toggle('theme-dark', false);
    LEGACY_THEME_KEYS.forEach(function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    });
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      metas[i].setAttribute('content', '#FAF7F2');
    }
  }

  applyAccessibility();
  forceLight();
  document.addEventListener('DOMContentLoaded', function () {
    applyAccessibility();
    forceLight();
  });
  window.addEventListener('storage', function (event) {
    if (event.key === TEXT_SCALE_KEY || event.key === REDUCED_MOTION_KEY) applyAccessibility();
  });
  if (motionMq && motionMq.addEventListener) {
    motionMq.addEventListener('change', applyAccessibility);
  }

  window.CosyTheme = {
    get: function () { return 'light'; },
    set: function () { forceLight(); },
    toggle: function () { forceLight(); }
  };
})();
