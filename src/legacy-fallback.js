/* Older browsers do not load ES modules; switch directly to the video fallback. */
(function () {
  if (typeof window.showSevenSpeedFallback === 'function') {
    window.showSevenSpeedFallback('legacy-browser');
  }
}());
