/* Service-worker update checks; the network remains authoritative for current releases. */
(function () {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  var hadController = Boolean(navigator.serviceWorker.controller);
  var reloadPending = false;

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) { hadController = true; return; }
    if (reloadPending) return;
    reloadPending = true;
    try { sessionStorage.setItem('seven-auto-update-reload', '1'); } catch (error) {}
    location.reload();
  });

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (registration) {
    registration.update().catch(function () {});
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) registration.update().catch(function () {});
    });
    window.setInterval(function () {
      if (!document.hidden) registration.update().catch(function () {});
    }, 20 * 60 * 1000);
  }).catch(function () {
    /* The app remains fully functional when service workers are unavailable. */
  });
})();
